// Contas: senha com scrypt + sal, sessão em cookie httpOnly, limite de tentativas de login.
import crypto from 'node:crypto';
import { newId, now } from './db.js';

const SESSION_DAYS = 30;

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}
export function checkPassword(pw, stored) {
  const [, s, h] = String(stored).split('$');
  if (!s || !h) return false;
  const want = Buffer.from(h, 'base64');
  const got = crypto.scryptSync(pw, Buffer.from(s, 'base64'), want.length);
  return crypto.timingSafeEqual(want, got);
}
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || ''));

export function createAuth(db, cfg) {
  const attempts = new Map(); // ip -> {n, until}

  function cookie(res, token, maxAgeSec) {
    const parts = [`lumi_sess=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
    if (cfg.secureCookies) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }
  function startSession(res, userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.insert('sessions', { token, user_id: userId, expires: Date.now() + SESSION_DAYS * 864e5 });
    cookie(res, token, SESSION_DAYS * 86400);
  }
  function endSession(req, res) {
    const t = readToken(req);
    if (t) db.run('DELETE FROM sessions WHERE token = ?', t);
    cookie(res, '', 0);
  }
  function readToken(req) {
    const m = /(?:^|;\s*)lumi_sess=([^;]+)/.exec(req.headers.cookie || '');
    return m ? m[1] : null;
  }
  function currentUser(req) {
    const t = readToken(req);
    if (!t) return null;
    const s = db.get('SELECT * FROM sessions WHERE token = ?', t);
    if (!s || s.expires < Date.now()) { if (s) db.run('DELETE FROM sessions WHERE token = ?', t); return null; }
    const u = db.get('SELECT id, email, name, role, created_at FROM users WHERE id = ?', s.user_id);
    return u || null;
  }

  function register({ email, name, password }) {
    email = String(email || '').trim().toLowerCase();
    if (!validEmail(email)) throw httpError(400, 'E-mail inválido.');
    if (String(password || '').length < 8) throw httpError(400, 'A senha precisa ter pelo menos 8 caracteres.');
    if (db.get('SELECT id FROM users WHERE email = ?', email)) throw httpError(409, 'Já existe uma conta com este e-mail. Entre com a sua senha.');
    const role = cfg.adminEmail && email === cfg.adminEmail.toLowerCase() ? 'admin' : 'cliente';
    return db.insert('users', { id: newId('u_'), email, name: String(name || '').trim().slice(0, 80), pass_hash: hashPassword(password), role, created_at: now() });
  }
  function login(ip, { email, password }) {
    const a = attempts.get(ip);
    if (a && a.until > Date.now()) throw httpError(429, 'Muitas tentativas. Espere alguns minutos e tente de novo.');
    const u = db.get('SELECT * FROM users WHERE email = ?', String(email || '').trim().toLowerCase());
    if (!u || !checkPassword(String(password || ''), u.pass_hash)) {
      const n = (a?.n || 0) + 1;
      attempts.set(ip, { n, until: n >= 8 ? Date.now() + 10 * 60e3 : 0 });
      throw httpError(401, 'E-mail ou senha incorretos.');
    }
    attempts.delete(ip);
    return u;
  }

  const requireUser = (req, res, next) => { req.user = currentUser(req); if (!req.user) return res.status(401).json({ error: 'Entre na sua conta para continuar.' }); next(); };
  const requireAdmin = (req, res, next) => { req.user = currentUser(req); if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Área só para a administradora.' }); next(); };

  return { register, login, startSession, endSession, currentUser, requireUser, requireAdmin };
}

export function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
