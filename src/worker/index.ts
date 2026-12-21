import { Hono } from 'hono';
import admin from './admin';
import messages from './messages';
import { userId, type UserIdVariables } from './user-id';

const app = new Hono<{ Bindings: Env; Variables: UserIdVariables }>();

app.use('/api/*', userId);

app.get('/api/health', (context) => context.json({ ok: true }));
app.route('/api/messages', messages);
app.route('/api/admin', admin);

export default app;
