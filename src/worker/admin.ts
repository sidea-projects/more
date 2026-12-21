import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { createMiddleware } from 'hono/factory';
import { verifyWithJwks } from 'hono/jwt';
import { contentError } from './messages';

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

// 검토한 뒤에 새 신고가 들어온 메시지도 다시 검토 대상(needs_review)으로 올린다
admin.get('/reports', async (context) => {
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
admin.patch('/messages/:id', async (context) => {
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

export default admin;
