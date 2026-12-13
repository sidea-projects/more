import { getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';

const COOKIE_NAME = 'uid';
const MAX_AGE = 400 * 24 * 60 * 60; // 브라우저가 허용하는 최대 유지 기간(400일)
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type UserIdVariables = { userId: string };

export const userId = createMiddleware<{ Variables: UserIdVariables }>(async (c, next) => {
  const saved = getCookie(c, COOKIE_NAME);
  const id = saved && UUID_V4.test(saved) ? saved : crypto.randomUUID();

  // 방문할 때마다 다시 내려 보내 유지 기간을 연장한다
  setCookie(c, COOKIE_NAME, id, {
    path: '/',
    maxAge: MAX_AGE,
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  });
  c.set('userId', id);
  await next();
});
