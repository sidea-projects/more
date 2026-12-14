import { Hono } from 'hono';
import { moderate, type ModerationReason } from './moderation/moderate';
import { kstToday, remainingReceives } from './quota';
import { userId, UUID_V4, type UserIdVariables } from './user-id';

const MAX_CONTENT_LENGTH = 100;
const CONTROL_CHARS = /[\p{Cc}\u2028\u2029]/u;
const MODERATION_MESSAGES: Record<ModerationReason, string> = {
  profanity: '상대가 상처받을 수 있는 표현이 있어요. 다른 말로 바꿔 주세요',
  personal_info: '연락처, 링크, SNS 아이디는 쓸 수 없어요',
  self_harm: '마음이 힘들다면 자살예방상담전화 109에 전화해 보세요',
};

const app = new Hono<{ Bindings: Env; Variables: UserIdVariables }>();

app.use('/api/*', userId);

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
  if (!content) {
    return context.json({ error: 'empty_content', message: '내용을 입력해 주세요' }, 400);
  }
  if ([...content].length > MAX_CONTENT_LENGTH) {
    return context.json({ error: 'content_too_long', message: '내용은 100자까지 쓸 수 있어요' }, 400);
  }
  if (CONTROL_CHARS.test(content)) {
    return context.json({ error: 'invalid_characters', message: '줄바꿈이나 특수 문자는 쓸 수 없어요' }, 400);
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

export default app;
