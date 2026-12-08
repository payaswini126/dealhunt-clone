import type { DB } from '../db/index.js';
import { hasValidChecksum, makeCode, normaliseCode } from './codes.js';

const DAY = 86_400_000;
export const PERIOD_DAYS = 30;
const RESTOCK_BELOW = 3;
const RESTOCK_BATCH = 6;

export class VaultError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

interface ServiceRow { id: string; name: string; category: string; perk: string; value_cents: number; color: string; emoji: string; prefix: string; status: string; note: string | null }
interface PlanRow { id: string; name: string; blurb: string; price_cents: number; monthly_codes: number; services: string; sort: number }
interface UserRow { id: string; plan_id: string | null; billing: string; period_start: string; created_at: string }

export function listServices(db: DB, now = Date.now()) {
  const services = db.prepare('SELECT * FROM services ORDER BY rowid').all() as unknown as ServiceRow[];
  const nowIso = new Date(now).toISOString();
  return services.map((s) => {
    const stock = db.prepare("SELECT COUNT(*) AS n, MAX(tested_at) AS last FROM codes WHERE service_id = ? AND status = 'ready' AND expires_at > ?").get(s.id, nowIso) as { n: number; last: string | null };
    const lastAny = db.prepare('SELECT MAX(tested_at) AS last FROM codes WHERE service_id = ?').get(s.id) as { last: string | null };
    const o = db.prepare("SELECT SUM(outcome = 'worked') AS worked, SUM(outcome = 'failed') AS failed FROM claims WHERE service_id = ?").get(s.id) as { worked: number | null; failed: number | null };
    const worked = o.worked ?? 0;
    const failed = o.failed ?? 0;
    return {
      id: s.id, name: s.name, category: s.category, perk: s.perk, valueCents: s.value_cents, color: s.color, emoji: s.emoji,
      status: s.status as 'live' | 'paused', note: s.note,
      stock: stock.n, lastTestedAt: stock.last ?? lastAny.last,
      worked, failed, successRate: worked + failed ? Math.round((worked / (worked + failed)) * 1000) / 10 : null,
    };
  });
}

export function listPlans(db: DB) {
  const plans = db.prepare('SELECT * FROM plans ORDER BY sort').all() as unknown as PlanRow[];
  return plans.map((p) => ({
    id: p.id, name: p.name, blurb: p.blurb, priceCents: p.price_cents,
    // Yearly billing: pay for 10 months, get 12.
    yearlyCents: p.price_cents * 10, monthlyCodes: p.monthly_codes, services: JSON.parse(p.services) as string[],
  }));
}

/** Every visitor gets their own demo member (id from the browser), created with a little history. */
export function ensureUser(db: DB, id: string, now = Date.now()): UserRow {
  const found = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
  if (found) return rollPeriod(db, found, now);
  const periodStart = new Date(now - 9 * DAY).toISOString();
  db.prepare('INSERT INTO users (id, plan_id, billing, period_start, created_at) VALUES (?,?,?,?,?)').run(id, 'everything', 'monthly', periodStart, new Date(now - 150 * DAY).toISOString());
  // Past months: claims that worked, so the savings chart has a story.
  const history: [string, number, 'worked' | 'failed' | null][] = [
    ['zipride', 140, 'worked'], ['munchly', 128, 'worked'], ['forkfast', 101, 'worked'], ['munchly', 96, 'failed'],
    ['zipride', 70, 'worked'], ['nestaway', 66, 'worked'], ['scootly', 41, 'worked'], ['forkfast', 37, 'worked'],
    ['munchly', 15, 'worked'], ['zipride', 6, 'worked'], ['forkfast', 2, null],
  ];
  const svc = db.prepare('SELECT prefix, value_cents FROM services WHERE id = ?');
  const insCode = db.prepare("INSERT INTO codes (service_id, code, tested_at, expires_at, status) VALUES (?,?,?,?,'claimed')");
  const insClaim = db.prepare('INSERT INTO claims (user_id, code_id, service_id, claimed_at, outcome, value_cents) VALUES (?,?,?,?,?,?)');
  for (const [serviceId, daysAgo, outcome] of history) {
    const s = svc.get(serviceId) as { prefix: string; value_cents: number };
    const at = now - daysAgo * DAY;
    const res = insCode.run(serviceId, makeCode(s.prefix), new Date(at - DAY).toISOString(), new Date(at + 29 * DAY).toISOString());
    insClaim.run(id, Number(res.lastInsertRowid), serviceId, new Date(at).toISOString(), outcome, s.value_cents);
  }
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow;
}

function rollPeriod(db: DB, user: UserRow, now: number): UserRow {
  let start = Date.parse(user.period_start);
  if (now - start < PERIOD_DAYS * DAY) return user;
  while (now - start >= PERIOD_DAYS * DAY) start += PERIOD_DAYS * DAY;
  db.prepare('UPDATE users SET period_start = ? WHERE id = ?').run(new Date(start).toISOString(), user.id);
  return { ...user, period_start: new Date(start).toISOString() };
}

function usedThisPeriod(db: DB, user: UserRow): number {
  // Codes reported as not working are refunded, so they don't count.
  const r = db.prepare("SELECT COUNT(*) AS n FROM claims WHERE user_id = ? AND claimed_at >= ? AND (outcome IS NULL OR outcome != 'failed')").get(user.id, user.period_start) as { n: number };
  return r.n;
}

export function getMember(db: DB, id: string, now = Date.now()) {
  const user = ensureUser(db, id, now);
  const plan = listPlans(db).find((p) => p.id === user.plan_id) ?? null;
  const used = usedThisPeriod(db, user);
  const saved = db.prepare("SELECT COALESCE(SUM(value_cents),0) AS c, COUNT(*) AS n FROM claims WHERE user_id = ? AND outcome = 'worked'").get(id) as { c: number; n: number };
  const spentMonths = Math.max(1, Math.ceil((now - Date.parse(user.created_at)) / (PERIOD_DAYS * DAY)));
  // Savings per calendar month for the last 6 months (pill chart on the dashboard).
  const months: { month: string; savedCents: number }[] = [];
  const d = new Date(now);
  for (let i = 5; i >= 0; i--) {
    const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i + 1, 1));
    const r = db.prepare("SELECT COALESCE(SUM(value_cents),0) AS c FROM claims WHERE user_id = ? AND outcome = 'worked' AND claimed_at >= ? AND claimed_at < ?").get(id, from.toISOString(), to.toISOString()) as { c: number };
    months.push({ month: from.toISOString().slice(0, 7), savedCents: r.c });
  }
  return {
    id: user.id,
    plan,
    billing: user.billing as 'monthly' | 'yearly',
    periodStart: user.period_start,
    periodEnds: new Date(Date.parse(user.period_start) + PERIOD_DAYS * DAY).toISOString(),
    credits: { total: plan?.monthlyCodes ?? 0, used, left: Math.max(0, (plan?.monthlyCodes ?? 0) - used) },
    savedCents: saved.c,
    workedCount: saved.n,
    // What the plan has cost so far vs what it saved: the "is it worth it" number.
    paidCents: (plan?.priceCents ?? 0) * spentMonths,
    months,
  };
}

export function subscribe(db: DB, id: string, planId: string, billing: 'monthly' | 'yearly', now = Date.now()) {
  ensureUser(db, id, now);
  if (!listPlans(db).some((p) => p.id === planId)) throw new VaultError(404, 'unknown_plan', 'That plan does not exist.');
  db.prepare('UPDATE users SET plan_id = ?, billing = ? WHERE id = ?').run(planId, billing, id);
  return getMember(db, id, now);
}

export function cancel(db: DB, id: string, now = Date.now()) {
  ensureUser(db, id, now);
  db.prepare('UPDATE users SET plan_id = NULL WHERE id = ?').run(id);
  return getMember(db, id, now);
}

/** Restock a live service from the "testing bench" when its ready pile runs low. */
export function restockIfLow(db: DB, serviceId: string, now = Date.now()): number {
  const s = db.prepare('SELECT prefix, status FROM services WHERE id = ?').get(serviceId) as { prefix: string; status: string } | undefined;
  if (!s || s.status !== 'live') return 0;
  const ready = db.prepare("SELECT COUNT(*) AS n FROM codes WHERE service_id = ? AND status = 'ready' AND expires_at > ?").get(serviceId, new Date(now).toISOString()) as { n: number };
  if (ready.n >= RESTOCK_BELOW) return 0;
  const ins = db.prepare("INSERT OR IGNORE INTO codes (service_id, code, tested_at, expires_at, status) VALUES (?,?,?,?,'ready')");
  for (let i = 0; i < RESTOCK_BATCH; i++) ins.run(serviceId, makeCode(s.prefix), new Date(now).toISOString(), new Date(now + 30 * DAY).toISOString());
  return RESTOCK_BATCH;
}

export function claimCode(db: DB, userId: string, serviceId: string, now = Date.now()) {
  const member = getMember(db, userId, now);
  const service = listServices(db, now).find((s) => s.id === serviceId);
  if (!service) throw new VaultError(404, 'unknown_service', 'We do not stock codes for that service.');
  if (!member.plan) throw new VaultError(402, 'no_plan', 'Pick a plan first to start claiming codes.');
  if (!member.plan.services.includes(serviceId)) throw new VaultError(403, 'not_in_plan', `${service.name} is not part of your ${member.plan.name}.`);
  if (service.status !== 'live') throw new VaultError(409, 'paused', service.note ?? `${service.name} is temporarily out of stock.`);
  if (member.credits.left <= 0) throw new VaultError(429, 'no_credits', 'You have used every code this period. Credits refill on your next billing date.');

  db.exec('BEGIN IMMEDIATE');
  try {
    restockIfLow(db, serviceId, now);
    // Hand out the freshest tested code that hasn't expired.
    const code = db.prepare("SELECT id, code, tested_at, expires_at FROM codes WHERE service_id = ? AND status = 'ready' AND expires_at > ? ORDER BY tested_at DESC LIMIT 1").get(serviceId, new Date(now).toISOString()) as { id: number; code: string; tested_at: string; expires_at: string } | undefined;
    if (!code) throw new VaultError(409, 'empty', `${service.name} just ran out. Try again in a minute.`);
    db.prepare("UPDATE codes SET status = 'claimed' WHERE id = ?").run(code.id);
    const res = db.prepare('INSERT INTO claims (user_id, code_id, service_id, claimed_at, outcome, value_cents) VALUES (?,?,?,?,NULL,?)').run(userId, code.id, serviceId, new Date(now).toISOString(), service.valueCents);
    db.exec('COMMIT');
    return getClaim(db, userId, Number(res.lastInsertRowid));
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

interface ClaimRow { id: number; service_id: string; claimed_at: string; outcome: string | null; value_cents: number; code: string; tested_at: string; expires_at: string; name: string; emoji: string; color: string; perk: string }

function toClaim(r: ClaimRow) {
  return {
    id: r.id, serviceId: r.service_id, serviceName: r.name, emoji: r.emoji, color: r.color, perk: r.perk,
    code: r.code, claimedAt: r.claimed_at, testedAt: r.tested_at, expiresAt: r.expires_at,
    outcome: r.outcome as 'worked' | 'failed' | null, valueCents: r.value_cents,
  };
}

const CLAIM_SQL = 'SELECT c.id, c.service_id, c.claimed_at, c.outcome, c.value_cents, k.code, k.tested_at, k.expires_at, s.name, s.emoji, s.color, s.perk FROM claims c JOIN codes k ON k.id = c.code_id JOIN services s ON s.id = c.service_id';

export function getClaim(db: DB, userId: string, claimId: number) {
  const r = db.prepare(`${CLAIM_SQL} WHERE c.user_id = ? AND c.id = ?`).get(userId, claimId) as ClaimRow | undefined;
  if (!r) throw new VaultError(404, 'unknown_claim', 'Claim not found.');
  return toClaim(r);
}

export function listClaims(db: DB, userId: string, now = Date.now()) {
  ensureUser(db, userId, now);
  return (db.prepare(`${CLAIM_SQL} WHERE c.user_id = ? ORDER BY c.claimed_at DESC, c.id DESC`).all(userId) as unknown as ClaimRow[]).map(toClaim);
}

/** Members report back. A dud code is retired for everyone and the credit comes back. */
export function reportOutcome(db: DB, userId: string, claimId: number, worked: boolean, now = Date.now()) {
  const claim = getClaim(db, userId, claimId);
  if (claim.outcome) throw new VaultError(409, 'already_reported', 'You already reported this code.');
  db.prepare('UPDATE claims SET outcome = ? WHERE id = ?').run(worked ? 'worked' : 'failed', claimId);
  if (!worked) {
    db.prepare("UPDATE codes SET status = 'retired' WHERE id = (SELECT code_id FROM claims WHERE id = ?)").run(claimId);
  }
  return { claim: getClaim(db, userId, claimId), member: getMember(db, userId, now) };
}

/** Public "is this code still good?" checker. */
export function checkCode(db: DB, input: string, now = Date.now()) {
  const code = normaliseCode(input);
  if (!hasValidChecksum(code)) {
    return { code, verdict: 'typo' as const, message: 'That doesn’t look like a Snagly code. Check for a missing or swapped character.' };
  }
  const r = db.prepare('SELECT k.status, k.tested_at, k.expires_at, s.name, s.emoji FROM codes k JOIN services s ON s.id = k.service_id WHERE k.code = ?').get(code) as { status: string; tested_at: string; expires_at: string; name: string; emoji: string } | undefined;
  if (!r) return { code, verdict: 'unknown' as const, message: 'Valid format, but this code never came from our vault.' };
  const base = { code, service: r.name, emoji: r.emoji, testedAt: r.tested_at, expiresAt: r.expires_at };
  if (r.status === 'retired') return { ...base, verdict: 'dud' as const, message: 'A member reported this one as not working, so we pulled it.' };
  if (Date.parse(r.expires_at) <= now) return { ...base, verdict: 'expired' as const, message: 'This code expired. Grab a fresh one from your dashboard.' };
  if (r.status === 'claimed') return { ...base, verdict: 'claimed' as const, message: 'Tested and valid, and already assigned to a member.' };
  return { ...base, verdict: 'ready' as const, message: 'Tested and waiting in the vault for the next member.' };
}

export function recentActivity(db: DB, limit = 12) {
  const rows = db.prepare("SELECT c.claimed_at, c.outcome, c.value_cents, s.name, s.emoji FROM claims c JOIN services s ON s.id = c.service_id WHERE c.user_id LIKE 'member-%' ORDER BY c.claimed_at DESC LIMIT ?").all(limit) as { claimed_at: string; outcome: string | null; value_cents: number; name: string; emoji: string }[];
  return rows.map((r) => ({ at: r.claimed_at, outcome: r.outcome, valueCents: r.value_cents, service: r.name, emoji: r.emoji }));
}

export function resetMember(db: DB, id: string) {
  db.prepare("UPDATE codes SET status = 'retired' WHERE id IN (SELECT code_id FROM claims WHERE user_id = ?)").run(id);
  db.prepare('DELETE FROM claims WHERE user_id = ?').run(id);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  return getMember(db, id);
}
