// Banco SQLite embutido no Node (node:sqlite): nada para instalar além do Node 22.13+.
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import crypto from 'node:crypto';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'cliente', created_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, subtitle TEXT, description TEXT,
  price_cents INTEGER NOT NULL DEFAULT 0, promo_cents INTEGER, category TEXT, cover TEXT, gallery TEXT,
  file_path TEXT, file_name TEXT, file_size INTEGER, version TEXT, published INTEGER DEFAULT 0,
  featured INTEGER DEFAULT 0, sort INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, status TEXT NOT NULL, total_cents INTEGER NOT NULL,
  discount_cents INTEGER DEFAULT 0, coupon TEXT, items TEXT NOT NULL, provider TEXT, provider_ref TEXT,
  created_at TEXT, paid_at TEXT
);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id);
CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY, kind TEXT NOT NULL, value INTEGER NOT NULL, expires TEXT, max_uses INTEGER,
  uses INTEGER DEFAULT 0, active INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS downloads (
  id TEXT PRIMARY KEY, order_id TEXT, user_id TEXT, product_id TEXT, at TEXT
);
`;

export const now = () => new Date().toISOString();
export const newId = (p = '') => p + crypto.randomBytes(9).toString('base64url');

const JSON_COLS = new Set(['gallery', 'items']);
const BOOL_COLS = new Set(['published', 'featured', 'active']);
export function parseRow(r) {
  if (!r) return r;
  const o = { ...r };
  for (const k of Object.keys(o)) {
    if (JSON_COLS.has(k) && typeof o[k] === 'string') { try { o[k] = JSON.parse(o[k]); } catch { /* texto */ } }
    if (BOOL_COLS.has(k)) o[k] = !!o[k];
  }
  return o;
}

export function openDb(dir) {
  const db = new DatabaseSync(path.join(dir, 'loja.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  const enc = (v) => (typeof v === 'boolean' ? (v ? 1 : 0) : v && typeof v === 'object' ? JSON.stringify(v) : v);
  return {
    all: (sql, ...a) => db.prepare(sql).all(...a).map(parseRow),
    get: (sql, ...a) => parseRow(db.prepare(sql).get(...a)),
    run: (sql, ...a) => db.prepare(sql).run(...a),
    insert(t, o) { const k = Object.keys(o); db.prepare(`INSERT INTO ${t} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map((x) => enc(o[x]) ?? null)); return o; },
    update(t, id, patch, key = 'id') { const k = Object.keys(patch); if (!k.length) return; db.prepare(`UPDATE ${t} SET ${k.map((x) => `${x} = ?`).join(', ')} WHERE ${key} = ?`).run(...k.map((x) => enc(patch[x]) ?? null), id); },
    tx(fn) { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    close: () => db.close(),
  };
}
