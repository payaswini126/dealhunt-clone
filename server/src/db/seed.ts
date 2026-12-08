import type { DatabaseSync } from 'node:sqlite';
import { makeCode, rng } from '../services/codes.js';

export const SERVICES = [
  { id: 'zipride', name: 'ZipRide', category: 'ride', perk: '€12 off one ride', value: 1200, color: '#DFFF3A', emoji: '🚕', prefix: 'ZIP', status: 'live', note: null },
  { id: 'gocab', name: 'GoCab', category: 'ride', perk: '€8 off two rides', value: 800, color: '#6FA8F5', emoji: '🚖', prefix: 'GOC', status: 'paused', note: 'Out of tested codes right now. Our testers are sourcing a fresh batch; use your credits on any other service meanwhile.' },
  { id: 'scootly', name: 'Scootly', category: 'ride', perk: 'Free unlock + 20 min', value: 450, color: '#BDEFD5', emoji: '🛴', prefix: 'SCT', status: 'live', note: null },
  { id: 'munchly', name: 'Munchly', category: 'food', perk: '€10 off first order', value: 1000, color: '#F26B5B', emoji: '🍜', prefix: 'MUN', status: 'live', note: null },
  { id: 'forkfast', name: 'ForkFast', category: 'food', perk: 'Free delivery + €6 off', value: 900, color: '#F9D65C', emoji: '🍕', prefix: 'FRK', status: 'live', note: null },
  { id: 'nestaway', name: 'Nestaway', category: 'stay', perk: '€25 off a stay of 2+ nights', value: 2500, color: '#F7A8D8', emoji: '🏡', prefix: 'NST', status: 'live', note: null },
] as const;

export const PLANS = [
  { id: 'rides', name: 'Ride Pack', blurb: 'Rides and scooters around town', price: 500, codes: 3, services: ['zipride', 'gocab', 'scootly'], sort: 1 },
  { id: 'food', name: 'Food Pack', blurb: 'Delivery nights, sorted', price: 500, codes: 3, services: ['munchly', 'forkfast'], sort: 2 },
  { id: 'everything', name: 'Everything', blurb: 'Every service, plus stays', price: 1600, codes: 10, services: SERVICES.map((s) => s.id), sort: 3 },
] as const;

const DAY = 86_400_000;

export function seed(db: DatabaseSync, now = Date.now()): void {
  const rand = rng(20261208);
  const insService = db.prepare(
    'INSERT INTO services (id, name, category, perk, value_cents, color, emoji, prefix, status, note) VALUES (?,?,?,?,?,?,?,?,?,?)',
  );
  for (const s of SERVICES) insService.run(s.id, s.name, s.category, s.perk, s.value, s.color, s.emoji, s.prefix, s.status, s.note);

  const insPlan = db.prepare('INSERT INTO plans (id, name, blurb, price_cents, monthly_codes, services, sort) VALUES (?,?,?,?,?,?,?)');
  for (const p of PLANS) insPlan.run(p.id, p.name, p.blurb, p.price, p.codes, JSON.stringify(p.services), p.sort);

  const insCode = db.prepare('INSERT INTO codes (service_id, code, tested_at, expires_at, status) VALUES (?,?,?,?,?)');
  const insClaim = db.prepare(
    'INSERT INTO claims (user_id, code_id, service_id, claimed_at, outcome, value_cents) VALUES (?,?,?,?,?,?)',
  );

  db.exec('BEGIN');
  for (const s of SERVICES) {
    // Community history: 120 days of claims by anonymous members, with real outcomes.
    const historic = 38 + Math.floor(rand() * 20);
    for (let i = 0; i < historic; i++) {
      const at = now - Math.floor(rand() * 120 * DAY) - DAY;
      const code = makeCode(s.prefix, rand);
      const res = insCode.run(s.id, code, new Date(at - DAY).toISOString(), new Date(at + 20 * DAY).toISOString(), 'claimed');
      const failRate = s.id === 'gocab' ? 0.22 : s.id === 'forkfast' ? 0.09 : 0.05;
      const outcome = rand() < 0.15 ? null : rand() < failRate ? 'failed' : 'worked';
      insClaim.run(`member-${Math.floor(rand() * 900) + 100}`, Number(res.lastInsertRowid), s.id, new Date(at).toISOString(), outcome, s.value);
    }
    // Tested stock that is ready to hand out (none for the paused service).
    const stock = s.status === 'paused' ? 0 : 6 + Math.floor(rand() * 8);
    for (let i = 0; i < stock; i++) {
      const tested = now - Math.floor(rand() * 3 * DAY);
      insCode.run(s.id, makeCode(s.prefix, rand), new Date(tested).toISOString(), new Date(tested + 30 * DAY).toISOString(), 'ready');
    }
    // A couple of codes already past their expiry so the checker has something to catch.
    for (let i = 0; i < 2; i++) {
      const tested = now - 45 * DAY - Math.floor(rand() * 10 * DAY);
      insCode.run(s.id, makeCode(s.prefix, rand), new Date(tested).toISOString(), new Date(tested + 30 * DAY).toISOString(), 'ready');
    }
  }
  db.exec('COMMIT');
}
