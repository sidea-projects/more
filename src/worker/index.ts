import { Hono } from 'hono';
import { userId, type UserIdVariables } from './user-id';

const app = new Hono<{ Bindings: Env; Variables: UserIdVariables }>();

app.use('/api/*', userId);

app.get('/api/health', (c) => c.json({ ok: true }));

export default app;
