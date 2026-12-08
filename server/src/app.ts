import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { getDb } from './db/index.js';
import {
  VaultError, cancel, checkCode, claimCode, getMember, listClaims, listPlans, listServices,
  recentActivity, reportOutcome, resetMember, subscribe,
} from './services/vault.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));

/** Demo members are keyed by an id the browser keeps in localStorage. No sign-up needed. */
function memberId(req: Request): string {
  const raw = String(req.header('x-snagly-member') ?? 'demo');
  return /^[a-zA-Z0-9_-]{3,40}$/.test(raw) ? raw : 'demo';
}

app.get('/api/health', (_req, res) => {
  getDb();
  res.json({ ok: true, service: 'snagly-api', time: new Date().toISOString() });
});

app.get('/api/catalog', (_req, res) => {
  const db = getDb();
  res.json({ services: listServices(db), plans: listPlans(db) });
});

app.get('/api/activity', (_req, res) => res.json({ activity: recentActivity(getDb()) }));

app.get('/api/me', (req, res) => res.json(getMember(getDb(), memberId(req))));

app.post('/api/me/subscription', (req, res) => {
  const body = z.object({ planId: z.string().min(1), billing: z.enum(['monthly', 'yearly']).default('monthly') }).parse(req.body);
  res.json(subscribe(getDb(), memberId(req), body.planId, body.billing));
});

app.delete('/api/me/subscription', (req, res) => res.json(cancel(getDb(), memberId(req))));

app.post('/api/me/reset', (req, res) => res.json(resetMember(getDb(), memberId(req))));

app.get('/api/claims', (req, res) => res.json({ claims: listClaims(getDb(), memberId(req)) }));

app.post('/api/claims', (req, res) => {
  const { serviceId } = z.object({ serviceId: z.string().min(1) }).parse(req.body);
  const db = getDb();
  const claim = claimCode(db, memberId(req), serviceId);
  res.status(201).json({ claim, member: getMember(db, memberId(req)) });
});

app.post('/api/claims/:id/outcome', (req, res) => {
  const { worked } = z.object({ worked: z.boolean() }).parse(req.body);
  res.json(reportOutcome(getDb(), memberId(req), Number(req.params.id), worked));
});

app.post('/api/check', (req, res) => {
  const { code } = z.object({ code: z.string().min(3).max(40) }).parse(req.body);
  res.json(checkCode(getDb(), code));
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found', message: 'No such API route.' }));

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof VaultError) return res.status(err.status).json({ error: err.code, message: err.message });
  if (err instanceof z.ZodError) return res.status(400).json({ error: 'bad_request', message: err.issues.map((i) => i.message).join('; ') });
  console.error(err);
  res.status(500).json({ error: 'server_error', message: 'Something went wrong on our side.' });
});

export default app;
