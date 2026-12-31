import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { createMiddleware } from 'hono/factory';
import { verifyWithJwks } from 'hono/jwt';
import { contentError } from './messages';

declare const __LOCAL_DEV__: boolean; // vite.config.ts에서 정한다

// 설정값이 비어 있으면 모두 막는다
const operatorOnly = createMiddleware<{ Bindings: Env }>(async (context, next) => {
  // 로컬에는 Access가 없어서 건너뛴다. 빌드하면 이 줄은 빠진다
  if (__LOCAL_DEV__) return next();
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

const admin = new Hono<{ Bindings: Env }>();

admin.use('*', csrf(), operatorOnly);

// 운영자 메시지는 직접 쓰는 글이라 욕설 필터를 거치지 않는다
admin.post('/messages', async (context) => {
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

const PAGE_SIZE = 10;

// 없는 페이지면 마지막 페이지로 맞춘다
function paginate(query: string | undefined, total: number) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, parseInt(query ?? '') || 1));
  return { page, totalPages, offset: (page - 1) * PAGE_SIZE };
}

// 기본은 운영자 메시지만, all=1이면 전체
admin.get('/messages', async (context) => {
  const where = context.req.query('all') === '1' ? '' : 'WHERE author_id IS NULL';
  const total = await context.env.DB.prepare(`SELECT count(*) AS total FROM messages ${where}`).first<number>('total');
  const { page, totalPages, offset } = paginate(context.req.query('page'), total ?? 0);
  const { results } = await context.env.DB.prepare(
    `SELECT id, content, hidden_at, created_at, author_id IS NULL AS by_operator FROM messages
     ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
  )
    .bind(PAGE_SIZE, offset)
    .all();
  return context.json({ messages: results, page, totalPages });
});

// 검토한 적 없거나 검토 후 새 신고가 온 메시지 (숨긴 메시지는 제외)
const NEEDS_REVIEW = 'm.hidden_at IS NULL AND (m.reviewed_at IS NULL OR m.reviewed_at < max(r.created_at))';

// 기본은 전체, hidden=1이면 숨긴 메시지만. total, hidden, has_todo는 페이지와 상관없이 전체 기준
admin.get('/reports', async (context) => {
  const hiddenOnly = context.req.query('hidden') === '1';
  const summary = await context.env.DB.prepare(
    `SELECT count(*) AS total, count(hidden_at) AS hidden, coalesce(max(needs_review), 0) AS has_todo
     FROM (
       SELECT m.hidden_at, ${NEEDS_REVIEW} AS needs_review
       FROM message_reports r JOIN messages m ON m.id = r.message_id
       GROUP BY m.id
     )`,
  ).first<{ total: number; hidden: number; has_todo: number }>();
  const count = hiddenOnly ? summary?.hidden : summary?.total;
  const { page, totalPages, offset } = paginate(context.req.query('page'), count ?? 0);

  const { results } = await context.env.DB.prepare(
    `SELECT m.id, m.content, m.hidden_at,
       ${NEEDS_REVIEW} AS needs_review,
       count(*) AS report_count, max(r.created_at) AS last_reported_at,
       sum(r.reason = 'offensive') AS offensive, sum(r.reason = 'spam') AS spam, sum(r.reason = 'privacy') AS privacy,
       sum(r.reason = 'concern') AS concern, sum(r.reason = 'other') AS other,
       json_group_array(r.reason_detail) FILTER (WHERE r.reason_detail IS NOT NULL) AS details
     FROM message_reports r JOIN messages m ON m.id = r.message_id
     ${hiddenOnly ? 'WHERE m.hidden_at IS NOT NULL' : ''}
     GROUP BY m.id
     ORDER BY needs_review DESC, last_reported_at DESC, m.id DESC LIMIT ? OFFSET ?`,
  )
    .bind(PAGE_SIZE, offset)
    .all<{ details: string }>();

  const reports = results.map((row) => ({ ...row, details: JSON.parse(row.details) }));
  return context.json({ ...summary, reports, page, totalPages });
});

// hidden: true면 숨기고 false면 보이게 둔다. 없으면 그대로 둔다 (다른 운영자가 숨긴 메시지를 다시 노출하지 않게)
// reviewedAt: 운영자가 화면에서 본 마지막 신고 시각. 그 뒤에 온 신고는 처리 전으로 남는다
admin.patch('/messages/:id', async (context) => {
  const messageId = Number(context.req.param('id'));
  const body = await context.req.json().catch(() => null);
  const hidden = body?.hidden ?? null;
  const reviewedAt = body?.reviewedAt ?? null;
  if (
    !Number.isSafeInteger(messageId) ||
    (hidden !== null && typeof hidden !== 'boolean') ||
    (reviewedAt !== null && !Number.isSafeInteger(reviewedAt))
  ) {
    return context.json({ error: 'invalid_body', message: '요청을 처리하지 못했어요. 다시 시도해 주세요' }, 400);
  }

  const { meta } = await context.env.DB.prepare(
    `UPDATE messages
     SET hidden_at = CASE WHEN ?2 IS NULL THEN hidden_at WHEN ?2 THEN coalesce(hidden_at, unixepoch()) END,
       reviewed_at = coalesce(max(reviewed_at, ?3), ?3, reviewed_at)
     WHERE id = ?1`,
  )
    .bind(messageId, hidden, reviewedAt)
    .run();
  if (meta.changes === 0) {
    return context.json({ error: 'not_found', message: '메시지를 찾을 수 없어요' }, 404);
  }
  return context.json({ ok: true });
});

// 받은 기록과 신고 기록까지 지운다. 하나라도 실패하면 모두 취소된다
admin.delete('/messages/:id', async (context) => {
  const id = context.req.param('id');
  const target = '(SELECT id FROM messages WHERE id = ? AND author_id IS NULL)';
  const results = await context.env.DB.batch([
    context.env.DB.prepare(`DELETE FROM message_reports WHERE message_id = ${target}`).bind(id),
    context.env.DB.prepare(`DELETE FROM deliveries WHERE message_id = ${target}`).bind(id),
    context.env.DB.prepare('DELETE FROM messages WHERE id = ? AND author_id IS NULL').bind(id),
  ]);
  if (results[2].meta.changes === 0) {
    return context.json({ error: 'not_found', message: '메시지를 찾을 수 없어요' }, 404);
  }
  return context.json({ ok: true });
});

export default admin;
