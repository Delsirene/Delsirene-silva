// Banco SQLite embutido no Node (node:sqlite) — sem dependências nativas para compilar.
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import crypto from 'node:crypto';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY, kind TEXT, file TEXT, mime TEXT, width INT, height INT,
  name TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, name TEXT, color TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT, category TEXT,
  data TEXT, favorite INT DEFAULT 0, builtin INT DEFAULT 0,
  created_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS items_type ON items(type);
CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY, file TEXT, thumb TEXT, width INT, height INT,
  folder_id TEXT, project_id TEXT, batch_id TEXT, job_id TEXT, parent_id TEXT,
  provider TEXT, model TEXT, kind TEXT, prompt TEXT, params TEXT, labels TEXT,
  review TEXT DEFAULT 'pendente', favorite INT DEFAULT 0, tags TEXT, note TEXT,
  cost REAL, warnings TEXT, created_at TEXT
);
CREATE INDEX IF NOT EXISTS images_folder ON images(folder_id);
CREATE INDEX IF NOT EXISTS images_batch ON images(batch_id);
CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY, name TEXT, project_id TEXT, folder_id TEXT, status TEXT,
  config TEXT, total INT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, batch_id TEXT, seq INT, type TEXT, status TEXT, provider TEXT,
  params TEXT, labels TEXT, warnings TEXT, attempts INT DEFAULT 0, error TEXT,
  image_id TEXT, cost REAL, created_at TEXT, started_at TEXT, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS jobs_batch ON jobs(batch_id);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY, file TEXT, poster TEXT, source_image_id TEXT, folder_id TEXT, batch_id TEXT, job_id TEXT,
  provider TEXT, model TEXT, prompt TEXT, params TEXT, labels TEXT, duration REAL, aspect TEXT,
  review TEXT DEFAULT 'pendente', favorite INT DEFAULT 0, note TEXT, cost REAL, warnings TEXT, created_at TEXT
);
CREATE INDEX IF NOT EXISTS videos_batch ON videos(batch_id);
`;
// Migrações simples (colunas novas em bancos antigos)
const MIGRATIONS = ['ALTER TABLE jobs ADD COLUMN video_id TEXT'];

export const now = () => new Date().toISOString();
export const newId = (p = '') => p + crypto.randomBytes(8).toString('hex');

const JSON_COLS = new Set(['data', 'params', 'labels', 'config', 'tags', 'warnings']);

export function parseRow(row) {
  if (!row) return row;
  const out = { ...row };
  for (const k of Object.keys(out)) {
    if (JSON_COLS.has(k) && typeof out[k] === 'string') {
      try { out[k] = JSON.parse(out[k]); } catch { /* mantém texto */ }
    }
    if ((k === 'favorite' || k === 'builtin')) out[k] = !!out[k];
  }
  return out;
}

export function openDb(dataDir) {
  const db = new DatabaseSync(path.join(dataDir, 'atelie.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  for (const m of MIGRATIONS) { try { db.exec(m); } catch { /* já aplicada */ } }

  const enc = (v) => (typeof v === 'boolean' ? (v ? 1 : 0) : (v && typeof v === 'object') ? JSON.stringify(v) : v);

  return {
    raw: db,
    all: (sql, ...p) => db.prepare(sql).all(...p).map(parseRow),
    get: (sql, ...p) => parseRow(db.prepare(sql).get(...p)),
    run: (sql, ...p) => db.prepare(sql).run(...p),
    insert(table, obj) {
      const keys = Object.keys(obj);
      const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`;
      db.prepare(sql).run(...keys.map((k) => enc(obj[k]) ?? null));
      return obj;
    },
    update(table, id, patch) {
      const keys = Object.keys(patch);
      if (!keys.length) return;
      const sql = `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`;
      db.prepare(sql).run(...keys.map((k) => enc(patch[k]) ?? null), id);
    },
    tx(fn) {
      db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    close: () => db.close(),
  };
}
