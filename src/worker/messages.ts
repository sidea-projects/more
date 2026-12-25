import { Hono } from 'hono';
import { moderate, type ModerationReason } from './moderation/moderate';
import { kstToday, REMAINING_SQL, remainingReceives } from './quota';
import { UUID_V4, type UserIdVariables } from './user-id';

const MAX_CONTENT_LENGTH = 100;
const CONTROL_CHARS = /[\p{Cc}\u2028\u2029]/u;
const REPORT_REASONS = ['offensive', 'spam', 'privacy', 'concern', 'other'];
const MODERATION_MESSAGES: Record<ModerationReason, string> = {
  profanity: '상대가 상처받을 수 있는 표현이 있어요. 다른 말로 바꿔 주세요',
  personal_info: '연락처, 링크, SNS 아이디는 쓸 수 없어요',
  self_harm: '마음이 힘들다면 자살예방상담전화 109에 전화해 보세요',
};

export function contentError(content: string) {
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

const messages = new Hono<{ Bindings: Env; Variables: UserIdVariables }>();

messages.post('/', async (context) => {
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
function receive(db: D1Database, receiverId: string, today: ReturnType<typeof kstToday>, firstOfDay = false) {
  return db
    .prepare(
      `INSERT INTO deliveries (receiver_id, message_id, delivered_on)
     SELECT ?1, id, ?3 FROM messages
     WHERE (${REMAINING_SQL}) > 0
       AND hidden_at IS NULL
       AND author_id IS NOT ?1
       AND id NOT IN (SELECT message_id FROM deliveries WHERE receiver_id = ?1)
       ${firstOfDay ? 'AND NOT EXISTS (SELECT 1 FROM deliveries WHERE receiver_id = ?1 AND delivered_on = ?3)' : ''}
     ORDER BY random() LIMIT 1
     RETURNING message_id AS id, (SELECT content FROM messages WHERE id = message_id) AS content`,
    )
    .bind(receiverId, today.start, today.date)
    .first<{ id: number; content: string }>();
}

messages.post('/receive', async (context) => {
  const receiverId = context.get('userId');
  const today = kstToday(Date.now());
  const message = await receive(context.env.DB, receiverId, today);
  return context.json({ message, remaining: await remainingReceives(context.env.DB, receiverId, today) });
});

// 화면이 열릴 때 부른다
messages.get('/today', async (context) => {
  const receiverId = context.get('userId');
  const today = kstToday(Date.now());
  await receive(context.env.DB, receiverId, today, true);
  const { results } = await context.env.DB.prepare(
    `SELECT m.id, iif(m.hidden_at IS NULL, m.content, NULL) AS content
     FROM deliveries d JOIN messages m ON m.id = d.message_id
     WHERE d.receiver_id = ? AND d.delivered_on = ?
     ORDER BY d.rowid`,
  )
    .bind(receiverId, today.date)
    .all<{ id: number; content: string | null }>();
  return context.json({ messages: results, remaining: await remainingReceives(context.env.DB, receiverId, today) });
});

messages.post('/:id/report', async (context) => {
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

export default messages;
