import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { createClient } from '@supabase/supabase-js';
import { authRoutes } from './infrastructure/http/authRoutes.js';
import { worklogRoutes } from './infrastructure/http/worklogRoutes.js';
import { hotdeskRoutes } from './infrastructure/http/hotdeskRoutes.js';
import { MockJiraAdapter } from './infrastructure/jira/MockJiraAdapter.js';
import { JiraCloudAdapter } from './infrastructure/jira/JiraCloudAdapter.js';
import { SupabaseWorklogRepo } from './infrastructure/supabase/SupabaseWorklogRepo.js';
import { SupabaseHotDeskRepo } from './infrastructure/supabase/SupabaseHotDeskRepo.js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET, PORT = '3001', JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !JWT_SECRET) throw new Error('Missing required env vars');

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const jiraApi = (JIRA_BASE_URL && JIRA_EMAIL && JIRA_API_TOKEN)
  ? new JiraCloudAdapter(JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN)
  : new MockJiraAdapter();

const worklogRepo = new SupabaseWorklogRepo(supabase);
const hotdeskRepo = new SupabaseHotDeskRepo(supabase);
const app = Fastify({ logger: { level: 'info' } });

await app.register(cors, { origin: process.env['ALLOWED_ORIGIN'] ?? 'http://localhost:5173', credentials: true });
await app.register(jwt, { secret: JWT_SECRET });
app.decorate('authenticate', async function (request: any, reply: any) {
  try { await request.jwtVerify(); }
  catch { reply.status(401).send({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid or missing token' } }); }
});

await app.register(authRoutes, { prefix: '/auth', supabase });
await app.register(worklogRoutes, { prefix: '/worklogs', worklogRepo, jiraApi });
await app.register(hotdeskRoutes, { prefix: '/hotdesk', hotdeskRepo });
app.get('/health', async () => ({ ok: true, ts: new Date().toISOString() }));

try { await app.listen({ port: parseInt(PORT), host: '0.0.0.0' }); console.log(`WorkSuite API on port ${PORT}`); }
catch (err) { app.log.error(err); process.exit(1); }