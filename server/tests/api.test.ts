import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { resetDbForTests } from '../src/db/index.js';
import { checksum, hasValidChecksum, makeCode, normaliseCode } from '../src/services/codes.js';

const as = (id: string) => ({ 'x-snagly-member': id });

beforeEach(() => resetDbForTests());

describe('codes', () => {
  it('generates codes with a valid check character', () => {
    const c = makeCode('ZIP');
    expect(c).toMatch(/^ZIP-\w{4}-\w{2}-\w$/);
    expect(hasValidChecksum(c)).toBe(true);
    const broken = c.slice(0, -1) + (c.endsWith('A') ? 'B' : 'A');
    expect(hasValidChecksum(broken)).toBe(false);
    expect(checksum('x')).toHaveLength(1);
  });
  it('normalises lowercase or spaced input', () => {
    expect(normaliseCode('zip ab cd ef g')).toBe('ZIP-ABCD-EF-G');
  });
});

describe('api', () => {
  it('reports health and a seeded catalog', async () => {
    expect((await request(app).get('/api/health')).body.ok).toBe(true);
    const { body } = await request(app).get('/api/catalog');
    expect(body.services).toHaveLength(6);
    expect(body.plans.map((p: { id: string }) => p.id)).toEqual(['rides', 'food', 'everything']);
    const gocab = body.services.find((s: { id: string }) => s.id === 'gocab');
    expect(gocab.status).toBe('paused');
    expect(gocab.stock).toBe(0);
  });

  it('creates a demo member with history and credits', async () => {
    const { body } = await request(app).get('/api/me').set(as('tester-1'));
    expect(body.plan.id).toBe('everything');
    expect(body.credits).toEqual({ total: 10, used: 2, left: 8 });
    expect(body.savedCents).toBeGreaterThan(0);
    expect(body.months).toHaveLength(6);
  });

  it('claims a fresh, unexpired code and spends a credit', async () => {
    const res = await request(app).post('/api/claims').set(as('tester-2')).send({ serviceId: 'munchly' });
    expect(res.status).toBe(201);
    expect(res.body.claim.code).toMatch(/^MUN-/);
    expect(Date.parse(res.body.claim.expiresAt)).toBeGreaterThan(Date.now());
    expect(res.body.member.credits.used).toBe(3);
    const check = await request(app).post('/api/check').send({ code: res.body.claim.code });
    expect(check.body.verdict).toBe('claimed');
  });

  it('never hands the same code to two members', async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const r = await request(app).post('/api/claims').set(as(`m-${i}`)).send({ serviceId: 'zipride' });
      expect(r.status).toBe(201);
      codes.add(r.body.claim.code);
    }
    expect(codes.size).toBe(8);
  });

  it('refunds the credit and retires a code reported as not working', async () => {
    const { body } = await request(app).post('/api/claims').set(as('tester-3')).send({ serviceId: 'forkfast' });
    const r = await request(app).post(`/api/claims/${body.claim.id}/outcome`).set(as('tester-3')).send({ worked: false });
    expect(r.body.claim.outcome).toBe('failed');
    expect(r.body.member.credits.used).toBe(2);
    const check = await request(app).post('/api/check').send({ code: body.claim.code });
    expect(check.body.verdict).toBe('dud');
    const again = await request(app).post(`/api/claims/${body.claim.id}/outcome`).set(as('tester-3')).send({ worked: true });
    expect(again.status).toBe(409);
  });

  it('adds savings when a code works', async () => {
    const before = (await request(app).get('/api/me').set(as('tester-4'))).body.savedCents;
    const { body } = await request(app).post('/api/claims').set(as('tester-4')).send({ serviceId: 'nestaway' });
    const r = await request(app).post(`/api/claims/${body.claim.id}/outcome`).set(as('tester-4')).send({ worked: true });
    expect(r.body.member.savedCents).toBe(before + 2500);
  });

  it('enforces plan coverage, paused services and the monthly limit', async () => {
    await request(app).post('/api/me/subscription').set(as('tester-5')).send({ planId: 'food' });
    expect((await request(app).post('/api/claims').set(as('tester-5')).send({ serviceId: 'zipride' })).status).toBe(403);
    // Food Pack has 3 codes; 2 are already used by the seeded history.
    expect((await request(app).post('/api/claims').set(as('tester-5')).send({ serviceId: 'munchly' })).status).toBe(201);
    const limit = await request(app).post('/api/claims').set(as('tester-5')).send({ serviceId: 'forkfast' });
    expect(limit.status).toBe(429);
    await request(app).post('/api/me/subscription').set(as('tester-5')).send({ planId: 'everything' });
    expect((await request(app).post('/api/claims').set(as('tester-5')).send({ serviceId: 'gocab' })).status).toBe(409);
  });

  it('requires a plan after cancelling', async () => {
    await request(app).delete('/api/me/subscription').set(as('tester-6'));
    expect((await request(app).post('/api/claims').set(as('tester-6')).send({ serviceId: 'munchly' })).status).toBe(402);
  });

  it('catches typos in the code checker', async () => {
    const r = await request(app).post('/api/check').send({ code: 'ZIP-AAAA-AA-?' });
    expect(['typo', 'unknown']).toContain(r.body.verdict);
    expect((await request(app).post('/api/check').send({})).status).toBe(400);
  });

  it('returns JSON 404 for unknown api routes', async () => {
    const r = await request(app).get('/api/nope');
    expect(r.status).toBe(404);
    expect(r.body.error).toBe('not_found');
  });
});
