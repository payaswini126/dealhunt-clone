import { createRequire } from 'node:module';
import path from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import { seed } from './seed.js';

/**
 * SQLite through Node's built-in node:sqlite (no native add-on to compile).
 * On Vercel only /tmp is writable, so the file lives there and is re-seeded
 * whenever a fresh function instance starts with an empty /tmp.
 */
const file =
  process.env.SNAGLY_DB ?? (process.env.VERCEL ? '/tmp/snagly.db' : path.resolve(process.cwd(), 'snagly.sqlite'));

// Loaded with require so bundlers (Vitest, Vercel) leave the built-in module alone.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
export type DB = DatabaseSyncType;

let db: DB | null = null;

export function getDb(): DB {
  if (db) return db;
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = ${file === ':memory:' ? 'MEMORY' : 'WAL'};
    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      perk TEXT NOT NULL,
      value_cents INTEGER NOT NULL,
      color TEXT NOT NULL,
      emoji TEXT NOT NULL,
      prefix TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      blurb TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      monthly_codes INTEGER NOT NULL,
      services TEXT NOT NULL,
      sort INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      plan_id TEXT,
      billing TEXT NOT NULL DEFAULT 'monthly',
      period_start TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service_id TEXT NOT NULL REFERENCES services(id),
      code TEXT NOT NULL UNIQUE,
      tested_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ready'
    );
    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      code_id INTEGER NOT NULL REFERENCES codes(id),
      service_id TEXT NOT NULL,
      claimed_at TEXT NOT NULL,
      outcome TEXT,
      value_cents INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS claims_user ON claims(user_id, claimed_at);
    CREATE INDEX IF NOT EXISTS codes_ready ON codes(service_id, status);
  `);
  const row = db.prepare('SELECT COUNT(*) AS n FROM services').get() as { n: number };
  if (row.n === 0) seed(db);
  return db;
}

/** Test helper: drop the cached handle so the next getDb() starts clean (in-memory DBs). */
export function resetDbForTests(): void {
  db?.close();
  db = null;
}
