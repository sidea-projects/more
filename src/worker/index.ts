import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { createMiddleware } from 'hono/factory';
import { verifyWithJwks } from 'hono/jwt';
import { moderate, type ModerationReason } from './moderation/moderate';
import { kstToday, REMAINING_SQL, remainingReceives } from './quota';
import { userId, UUID_V4, type UserIdVariables } from './user-id';

const MAX_CONTENT_LENGTH = 100;
const CONTROL_CHARS = /[\p{Cc}\u2028\u2029]/u;
const REPORT_REASONS = ['offensive', 'spam', 'privacy', 'concern', 'other'];
const MODERATION_MESSAGES: Record<ModerationReason, string> = {
  profanity: '상대가 상처받을 수 있는 표현이 있어요. 다른 말로 바꿔 주세요',
  personal_info: '연락처, 링크, SNS 아이디는 쓸 수 없어요',
  self_harm: '마음이 힘들다면 자살예방상담전화 109에 전화해 보세요',
};

function contentError(content: string) {
  if (!content) {
    return { error: 'empty_content', message: '내용을 입력해 주세요' };
  }
  if ([...content].length > MAX_CONTENT_LENGTH) {
    return { error: 'content_too_long', message: '내용은 100자까지 쓸 수 있어요' };
  }
  if (CONTROL_CHARS.test(content)) {
    return { error: 'invalid_characters', message: '줄바꿈이나 특수 문자는 쓸 수 없어요' };
  }
  return null;
}

// 설정값이 비어 있으면 모두 막는다
const operatorOnly = createMiddleware<{ Bindings: Env }>(async (context, next) => {
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud } = context.env;
  const token = context.req.header('Cf-Access-Jwt-Assertion');
  const verified =
    team &&
    aud &&
    token &&
    (await verifyWithJwks(token, {
      jwks_uri: `${team}/cdn-cgi/access/certs`,
      allowedAlgorithms: ['RS256'],
      verification: { iss: team, aud },
    }).catch(() => null));
  if (!verified) {
    return context.json({ error: 'forbidden', message: '운영자만 사용할 수 있어요' }, 403);
  }
  await next();
});

const app = new Hono<{ Bindings: Env; Variables: UserIdVariables }>();

app.use('/api/*', userId);
app.use('/api/admin/*', csrf(), operatorOnly);

app.get('/api/health', (context) => context.json({ ok: true }));

app.post('/api/messages', async (context) => {
  const body = await context.req.json().catch(() => null);
  if (!body) {
    return context.json({ error: 'invalid_body', message: '요청을 처리하지 못했어요. 다시 시도해 주세요' }, 400);
  }
  const requestId = body.requestId;
  if (typeof requestId !== 'string' || !UUID_V4.test(requestId)) {
    return context.json({ error: 'invalid_request_id', message: '요청을 처리하지 못했어요. 다시 시도해 주세요' }, 400);
  }

  const content = typeof body.content === 'string' ? body.content.normalize('NFC').trim() : '';
  const invalid = contentError(content);
  if (invalid) {
    return context.json(invalid, 400);
  }
  const verdict = moderate(content);
  if (!verdict.ok) {
    return context.json({ error: verdict.reason, message: MODERATION_MESSAGES[verdict.reason] }, 400);
  }

  const now = Date.now();
  const authorId = context.get('userId');
  await context.env.DB.prepare(
    `INSERT INTO messages (author_id, request_id, content, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (author_id, request_id) DO NOTHING`,
  )
    .bind(authorId, requestId, content, Math.floor(now / 1000))
    .run();

  return context.json({ remaining: await remainingReceives(context.env.DB, authorId, kstToday(now)) });
});

// 남은 횟수 확인과 수신 기록 저장을 SQL 한 번(INSERT ... SELECT)으로 처리해, 동시에 요청해도 하루 한도를 넘지 않는다
app.post('/api/messages/receive', async (context) => {
  const receiverId = context.get('userId');
  const today = kstToday(Date.now());
  const message = await context.env.DB.prepare(
    `INSERT INTO deliveries (receiver_id, message_id, delivered_on)
     SELECT ?1, id, ?3 FROM messages
     WHERE (${REMAINING_SQL}) > 0
       AND hidden_at IS NULL
       AND author_id IS NOT ?1
       AND id NOT IN (SELECT message_id FROM deliveries WHERE receiver_id = ?1)
     ORDER BY random() LIMIT 1
     RETURNING message_id AS id, (SELECT content FROM messages WHERE id = message_id) AS content`,
  )
    .bind(receiverId, today.start, today.date)
    .first<{ id: number; content: string }>();

  return context.json({ message, remaining: await remainingReceives(context.env.DB, receiverId, today) });
});

app.post('/api/messages/:id/report', async (context) => {
  const messageId = Number(context.req.param('id'));
  const body = await context.req.json().catch(() => null);
  if (!Number.isSafeInteger(messageId) || !body || !REPORT_REASONS.includes(body.reason)) {
    return context.json({ error: 'invalid_body', message: '요청을 처리하지 못했어요. 다시 시도해 주세요' }, 400);
  }

  let detail: string | null = null;
  if (body.reason === 'other') {
    detail = typeof body.detail === 'string' ? body.detail.normalize('NFC').trim() : '';
    if (!detail) {
      return context.json({ error: 'empty_detail', message: '신고 사유를 입력해 주세요' }, 400);
    }
    if ([...detail].length > MAX_CONTENT_LENGTH) {
      return context.json({ error: 'detail_too_long', message: '신고 사유는 100자까지 쓸 수 있어요' }, 400);
    }
    if (CONTROL_CHARS.test(detail)) {
      return context.json({ error: 'invalid_characters', message: '줄바꿈이나 특수 문자는 쓸 수 없어요' }, 400);
    }
  }

  // 받은 기록에 있을 때만 저장되므로, 받지 않은 메시지는 신고해도 저장되지 않는다
  const reporterId = context.get('userId');
  await context.env.DB.prepare(
    `INSERT INTO message_reports (message_id, reporter_id, reason, reason_detail)
     SELECT message_id, receiver_id, ?3, ?4 FROM deliveries WHERE receiver_id = ?1 AND message_id = ?2
     ON CONFLICT DO NOTHING`,
  )
    .bind(reporterId, messageId, body.reason, detail)
    .run();

  return context.json({ ok: true });
});

// 운영자 메시지는 직접 쓰는 글이라 욕설 필터를 거치지 않는다
app.post('/api/admin/messages', async (context) => {
  const body = await context.req.json().catch(() => null);
  const content = typeof body?.content === 'string' ? body.content.normalize('NFC').trim() : '';
  const invalid = contentError(content);
  if (invalid) {
    return context.json(invalid, 400);
  }

  const message = await context.env.DB.prepare('INSERT INTO messages (content) VALUES (?) RETURNING id')
    .bind(content)
    .first<{ id: number }>();
  return context.json(message);
});

// 검토한 뒤에 새 신고가 들어온 메시지도 다시 검토 대상(needs_review)으로 올린다
app.get('/api/admin/reports', async (context) => {
  const { results } = await context.env.DB.prepare(
    `SELECT m.id, m.content, m.hidden_at, m.reviewed_at,
       m.reviewed_at IS NULL OR m.reviewed_at < max(r.created_at) AS needs_review,
       count(*) AS report_count, max(r.created_at) AS last_reported_at,
       sum(r.reason = 'offensive') AS offensive, sum(r.reason = 'spam') AS spam, sum(r.reason = 'privacy') AS privacy,
       sum(r.reason = 'concern') AS concern, sum(r.reason = 'other') AS other,
       json_group_array(r.reason_detail) FILTER (WHERE r.reason_detail IS NOT NULL) AS details
     FROM message_reports r JOIN messages m ON m.id = r.message_id
     GROUP BY m.id
     ORDER BY needs_review DESC, last_reported_at DESC`,
  ).all<{ details: string }>();

  return context.json({ reports: results.map((row) => ({ ...row, details: JSON.parse(row.details) })) });
});

// hidden: true면 숨기고 false면 보이게 둔다. 어느 쪽이든 검토한 것으로 기록한다
app.patch('/api/admin/messages/:id', async (context) => {
  const messageId = Number(context.req.param('id'));
  const body = await context.req.json().catch(() => null);
  if (!Number.isSafeInteger(messageId) || typeof body?.hidden !== 'boolean') {
    return context.json({ error: 'invalid_body', message: '요청을 처리하지 못했어요. 다시 시도해 주세요' }, 400);
  }

  const { meta } = await context.env.DB.prepare(
    `UPDATE messages
     SET hidden_at = CASE WHEN ?2 THEN coalesce(hidden_at, unixepoch()) END, reviewed_at = unixepoch()
     WHERE id = ?1`,
  )
    .bind(messageId, body.hidden ? 1 : 0)
    .run();
  if (meta.changes === 0) {
    return context.json({ error: 'not_found', message: '메시지를 찾을 수 없어요' }, 404);
  }
  return context.json({ ok: true });
});

export default app;
