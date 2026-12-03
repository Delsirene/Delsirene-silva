// Lumi Store: API + site. Catálogo, contas, pedidos, Mercado Pago, downloads protegidos e painel.
import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb, newId, now } from './db.js';
import { createAuth, httpError, hashPassword } from './auth.js';
import { createPayments } from './payments.js';
import { seed } from './seed.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createApp(opts = {}) {
  const dataDir = path.resolve(ROOT, opts.dataDir || process.env.DATA_DIR || './data');
  const dirs = { files: path.join(dataDir, 'arquivos'), media: path.join(dataDir, 'midia'), tmp: path.join(dataDir, 'tmp') };
  for (const d of [dataDir, ...Object.values(dirs)]) fs.mkdirSync(d, { recursive: true });
  const cfg = {
    adminEmail: (opts.adminEmail ?? process.env.ADMIN_EMAIL ?? '').trim().toLowerCase(),
    publicUrl: (opts.publicUrl ?? process.env.PUBLIC_URL ?? '').replace(/\/$/, ''),
    secureCookies: opts.secureCookies ?? process.env.NODE_ENV === 'production',
  };
  const secretFile = path.join(dataDir, '.secret');
  if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  const SECRET = fs.readFileSync(secretFile, 'utf8').trim();

  const db = openDb(dataDir);
  const settings = {
    get: (k) => db.get('SELECT value FROM settings WHERE key = ?', k)?.value ?? null,
    set: (k, v) => db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, v == null ? null : String(v)),
  };
  const auth = createAuth(db, cfg);
  const pay = opts.payments || createPayments({ settings });
  seed({ db, settings, dirs });

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); next(); });
  app.use(express.json({ limit: '1mb' }));
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const baseUrl = (req) => cfg.publicUrl || `${req.protocol}://${req.get('host')}`;
  const pub = (p) => { if (!p) return p; const { file_path, ...rest } = p; return { ...rest, has_file: !!file_path }; };
  const priceOf = (p) => (p.promo_cents != null && p.promo_cents > 0 && p.promo_cents < p.price_cents ? p.promo_cents : p.price_cents);
  const slugify = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'produto';

  // ---------- loja (público) ----------
  app.get('/api/store', (req, res) => {
    const u = auth.currentUser(req);
    const cats = db.all("SELECT category, COUNT(*) n FROM products WHERE published = 1 AND category IS NOT NULL AND category != '' GROUP BY category ORDER BY category").map((r) => ({ name: r.category, n: r.n }));
    res.json({
      name: settings.get('store_name'), tagline: settings.get('tagline'), about: settings.get('about'),
      instagram: settings.get('instagram'), whatsapp: settings.get('whatsapp'), email: settings.get('contact_email'),
      paymentMode: pay.mode(), categories: cats, user: u,
    });
  });
  app.get('/api/products', (req, res) => {
    const u = auth.currentUser(req);
    const where = [u?.role === 'admin' && req.query.drafts ? '1=1' : 'published = 1'], args = [];
    if (req.query.cat) { where.push('category = ?'); args.push(req.query.cat); }
    if (req.query.q) { where.push('(title LIKE ? OR subtitle LIKE ? OR description LIKE ?)'); args.push(...Array(3).fill(`%${req.query.q}%`)); }
    if (req.query.featured) where.push('featured = 1');
    res.json({ products: db.all(`SELECT * FROM products WHERE ${where.join(' AND ')} ORDER BY featured DESC, sort, created_at DESC`, ...args).map(pub) });
  });
  app.get('/api/products/:slug', (req, res) => {
    const u = auth.currentUser(req);
    const p = db.get('SELECT * FROM products WHERE slug = ?', req.params.slug);
    if (!p || (!p.published && u?.role !== 'admin')) return res.status(404).json({ error: 'Produto não encontrado.' });
    res.json({ product: pub(p) });
  });
  app.use('/midia', express.static(dirs.media, { maxAge: '7d' }));

  // ---------- contas ----------
  app.post('/api/auth/register', (req, res) => {
    const u = auth.register(req.body || {});
    auth.startSession(res, u.id);
    res.status(201).json({ user: { id: u.id, email: u.email, name: u.name, role: u.role } });
  });
  app.post('/api/auth/login', (req, res) => {
    const u = auth.login(req.ip, req.body || {});
    auth.startSession(res, u.id);
    res.json({ user: { id: u.id, email: u.email, name: u.name, role: u.role } });
  });
  app.post('/api/auth/logout', (req, res) => { auth.endSession(req, res); res.json({ ok: true }); });
  app.get('/api/me', (req, res) => res.json({ user: auth.currentUser(req) }));
  app.put('/api/me', auth.requireUser, (req, res) => {
    const { name, password, newPassword } = req.body || {};
    const patch = {};
    if (name != null) patch.name = String(name).trim().slice(0, 80);
    if (newPassword) {
      const full = db.get('SELECT * FROM users WHERE id = ?', req.user.id);
      try { auth.login(req.ip, { email: full.email, password }); } catch { throw httpError(400, 'Senha atual incorreta.'); }
      if (String(newPassword).length < 8) throw httpError(400, 'A nova senha precisa ter pelo menos 8 caracteres.');
      patch.pass_hash = hashPassword(String(newPassword));
    }
    db.update('users', req.user.id, patch);
    res.json({ user: auth.currentUser(req) });
  });

  // ---------- cupons e pedidos ----------
  function applyCoupon(code, subtotal) {
    if (!code) return { discount: 0, coupon: null };
    const c = db.get('SELECT * FROM coupons WHERE code = ?', String(code).trim().toUpperCase());
    if (!c || !c.active) throw httpError(400, 'Cupom inválido.');
    if (c.expires && c.expires < new Date().toISOString().slice(0, 10)) throw httpError(400, 'Este cupom expirou.');
    if (c.max_uses && c.uses >= c.max_uses) throw httpError(400, 'Este cupom já foi usado o máximo de vezes.');
    const discount = Math.min(subtotal, c.kind === 'pct' ? Math.round(subtotal * c.value / 100) : c.value);
    return { discount, coupon: c.code };
  }
  function buildOrder(productIds, couponCode) {
    const ids = [...new Set((productIds || []).map(String))].slice(0, 30);
    if (!ids.length) throw httpError(400, 'O carrinho está vazio.');
    const products = ids.map((id) => db.get('SELECT * FROM products WHERE id = ? AND published = 1', id)).filter(Boolean);
    if (products.length !== ids.length) throw httpError(400, 'Algum produto do carrinho não está mais disponível. Atualize a página.');
    const subtotal = products.reduce((a, p) => a + priceOf(p), 0);
    const { discount, coupon } = applyCoupon(couponCode, subtotal);
    const total = subtotal - discount;
    // distribui o desconto entre os itens (o Mercado Pago exige que a soma bata com o total)
    let rest = total;
    const items = products.map((p, i) => {
      const final = i === products.length - 1 ? rest : Math.round(priceOf(p) * (subtotal ? total / subtotal : 0));
      rest -= final;
      return { product_id: p.id, title: p.title, slug: p.slug, price_cents: priceOf(p), final_cents: final, cover: p.cover };
    });
    return { items, subtotal, discount, total, coupon };
  }
  app.post('/api/coupons/check', (req, res) => {
    const o = buildOrder(req.body?.items, req.body?.coupon);
    res.json({ subtotal: o.subtotal, discount: o.discount, total: o.total, coupon: o.coupon });
  });
  function markPaid(orderId, provider, ref) {
    const o = db.get('SELECT * FROM orders WHERE id = ?', orderId);
    if (!o || o.status === 'pago') return o;
    db.tx(() => {
      db.update('orders', orderId, { status: 'pago', paid_at: now(), provider, provider_ref: ref || o.provider_ref });
      if (o.coupon) db.run('UPDATE coupons SET uses = uses + 1 WHERE code = ?', o.coupon);
    });
    return db.get('SELECT * FROM orders WHERE id = ?', orderId);
  }
  app.post('/api/orders', auth.requireUser, wrap(async (req, res) => {
    const o = buildOrder(req.body?.items, req.body?.coupon);
    // não deixa comprar de novo o que já tem
    const owned = new Set(db.all("SELECT items FROM orders WHERE user_id = ? AND status = 'pago'", req.user.id).flatMap((r) => r.items.map((i) => i.product_id)));
    const dup = o.items.find((i) => owned.has(i.product_id));
    if (dup) throw httpError(409, `Você já tem "${dup.title}". Ele está em Minhas compras.`);
    const order = db.insert('orders', { id: newId('p_'), user_id: req.user.id, status: 'pendente', total_cents: o.total, discount_cents: o.discount, coupon: o.coupon, items: o.items, provider: pay.mode(), created_at: now() });
    if (o.total === 0) { markPaid(order.id, 'gratis'); return res.status(201).json({ order: db.get('SELECT * FROM orders WHERE id = ?', order.id), checkoutUrl: null }); }
    const ck = await pay.createCheckout({ order: { ...order, items: o.items }, user: req.user, baseUrl: baseUrl(req) });
    if (ck.ref) db.update('orders', order.id, { provider_ref: ck.ref });
    res.status(201).json({ order, checkoutUrl: ck.url, provider: ck.provider });
  }));
  const lastCheck = new Map();
  app.get('/api/orders', auth.requireUser, (req, res) => res.json({ orders: db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', req.user.id) }));
  app.get('/api/orders/:id', auth.requireUser, wrap(async (req, res) => {
    let o = db.get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!o) return res.status(404).json({ error: 'Pedido não encontrado.' });
    // ao voltar do Mercado Pago, confere o pagamento direto na API (caso o aviso ainda não tenha chegado)
    if (o.status === 'pendente' && pay.mode() === 'mercadopago' && o.provider === 'mercadopago') {
      const last = lastCheck.get(o.id) || 0;
      if (req.query.payment_id || Date.now() - last > 10e3) {
        lastCheck.set(o.id, Date.now());
        try {
          const p = req.query.payment_id ? await pay.fetchPayment(req.query.payment_id) : await pay.findByOrder?.(o.id);
          if (p && p.orderId === o.id && p.status === 'approved' && p.amountCents >= o.total_cents) o = markPaid(o.id, 'mercadopago', p.id);
        } catch { /* o aviso confirma depois */ }
      }
    }
    res.json({ order: o, paymentMode: pay.mode() });
  }));
  app.post('/api/orders/:id/simular-pagamento', auth.requireUser, (req, res) => {
    if (pay.mode() !== 'teste') throw httpError(403, 'O pagamento de teste só existe no modo teste.');
    const o = db.get('SELECT * FROM orders WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!o) throw httpError(404, 'Pedido não encontrado.');
    res.json({ order: markPaid(o.id, 'teste', 'teste') });
  });
  app.post('/api/webhooks/mercadopago', wrap(async (req, res) => {
    const id = req.body?.data?.id || req.query['data.id'] || (req.query.topic === 'payment' ? req.query.id : null);
    const type = req.body?.type || req.query.type || req.query.topic;
    if (!id || (type && type !== 'payment')) return res.json({ ok: true });
    const p = await pay.fetchPayment(id);
    const o = p.orderId && db.get('SELECT * FROM orders WHERE id = ?', p.orderId);
    if (!o) return res.json({ ok: true });
    if (p.status === 'approved' && p.amountCents >= o.total_cents) markPaid(o.id, 'mercadopago', p.id);
    else if (['cancelled', 'rejected'].includes(p.status) && o.status === 'pendente') db.update('orders', o.id, { status: 'cancelado', provider_ref: p.id });
    else if (p.status === 'refunded' || p.status === 'charged_back') db.update('orders', o.id, { status: 'reembolsado' });
    res.json({ ok: true });
  }));

  // ---------- biblioteca e downloads protegidos ----------
  const downloadLimit = () => Number(settings.get('download_limit') || 20);
  app.get('/api/library', auth.requireUser, (req, res) => {
    const orders = db.all("SELECT * FROM orders WHERE user_id = ? AND status = 'pago' ORDER BY paid_at DESC", req.user.id);
    const seen = new Set(), items = [];
    for (const o of orders) for (const it of o.items) {
      if (seen.has(it.product_id)) continue; seen.add(it.product_id);
      const p = db.get('SELECT * FROM products WHERE id = ?', it.product_id);
      const used = db.get('SELECT COUNT(*) n FROM downloads WHERE user_id = ? AND product_id = ?', req.user.id, it.product_id).n;
      items.push({ order_id: o.id, paid_at: o.paid_at, product: p ? pub(p) : { id: it.product_id, title: it.title }, downloads_used: used, downloads_limit: downloadLimit() });
    }
    res.json({ items });
  });
  const sign = (payload) => { const b = Buffer.from(JSON.stringify(payload)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', SECRET).update(b).digest('base64url'); };
  const verify = (tok) => {
    const [b, s] = String(tok).split('.');
    if (!b || !s) return null;
    const want = crypto.createHmac('sha256', SECRET).update(b).digest('base64url');
    if (s.length !== want.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want))) return null;
    const p = JSON.parse(Buffer.from(b, 'base64url').toString());
    return p.e > Date.now() ? p : null;
  };
  app.post('/api/library/:productId/link', auth.requireUser, (req, res) => {
    const pid = req.params.productId;
    const o = db.all("SELECT * FROM orders WHERE user_id = ? AND status = 'pago'", req.user.id).find((x) => x.items.some((i) => i.product_id === pid));
    if (!o) throw httpError(403, 'Este produto não está nas suas compras.');
    const p = db.get('SELECT * FROM products WHERE id = ?', pid);
    if (!p?.file_path || !fs.existsSync(path.join(dirs.files, p.file_path))) throw httpError(404, 'O arquivo deste produto está sendo atualizado. Tente de novo mais tarde ou fale com a gente.');
    const used = db.get('SELECT COUNT(*) n FROM downloads WHERE user_id = ? AND product_id = ?', req.user.id, pid).n;
    if (used >= downloadLimit()) throw httpError(429, 'Você atingiu o limite de downloads deste produto. Fale com a gente que liberamos mais.');
    res.json({ url: '/dl/' + sign({ o: o.id, p: pid, u: req.user.id, e: Date.now() + 10 * 60e3 }) });
  });
  app.get('/dl/:token', (req, res) => {
    const t = verify(req.params.token);
    if (!t) return res.status(410).type('text/plain; charset=utf-8').send('Este link de download expirou. Volte em Minhas compras e toque em Baixar de novo.');
    const p = db.get('SELECT * FROM products WHERE id = ?', t.p);
    const file = p?.file_path && path.join(dirs.files, p.file_path);
    if (!file || !fs.existsSync(file)) return res.status(404).type('text/plain; charset=utf-8').send('Arquivo não encontrado.');
    db.insert('downloads', { id: newId('d_'), order_id: t.o, user_id: t.u, product_id: t.p, at: now() });
    res.download(file, p.file_name || path.basename(file));
  });

  // ---------- painel da administradora ----------
  const A = auth.requireAdmin;
  const upImg = multer({ dest: dirs.tmp, limits: { fileSize: 15 * 1024 * 1024 } });
  const upZip = multer({ dest: dirs.tmp, limits: { fileSize: 2 * 1024 * 1024 * 1024 } });

  app.get('/api/admin/stats', A, (req, res) => {
    const paid = db.all("SELECT * FROM orders WHERE status = 'pago'");
    const day = new Date().toISOString().slice(0, 10), month = day.slice(0, 7);
    const sumOf = (arr) => arr.reduce((a, o) => a + o.total_cents, 0);
    const series = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); series.push({ d, v: sumOf(paid.filter((o) => (o.paid_at || '').startsWith(d))) }); }
    const top = {};
    for (const o of paid) for (const it of o.items) { top[it.product_id] = top[it.product_id] || { title: it.title, n: 0, v: 0 }; top[it.product_id].n++; top[it.product_id].v += it.final_cents; }
    res.json({
      today: sumOf(paid.filter((o) => (o.paid_at || '').startsWith(day))), month: sumOf(paid.filter((o) => (o.paid_at || '').startsWith(month))), total: sumOf(paid),
      orders: paid.length, pending: db.get("SELECT COUNT(*) n FROM orders WHERE status = 'pendente'").n,
      customers: db.get("SELECT COUNT(*) n FROM users WHERE role = 'cliente'").n, downloads: db.get('SELECT COUNT(*) n FROM downloads').n,
      series, top: Object.values(top).sort((a, b) => b.v - a.v).slice(0, 5), paymentMode: pay.mode(),
      checklist: {
        produtos: db.get('SELECT COUNT(*) n FROM products WHERE published = 1').n,
        semArquivo: db.get('SELECT COUNT(*) n FROM products WHERE published = 1 AND (file_path IS NULL OR file_path = \'\')').n,
        pagamento: pay.mode() === 'mercadopago',
      },
    });
  });
  app.get('/api/admin/products', A, (req, res) => res.json({ products: db.all('SELECT * FROM products ORDER BY featured DESC, sort, created_at DESC').map((p) => ({ ...pub(p), sales: db.all("SELECT items FROM orders WHERE status = 'pago'").filter((o) => o.items.some((i) => i.product_id === p.id)).length })) }));
  function productPatch(b) {
    const patch = {};
    for (const k of ['title', 'subtitle', 'description', 'category', 'version']) if (b[k] != null) patch[k] = String(b[k]).slice(0, k === 'description' ? 20000 : 200);
    for (const k of ['price_cents', 'promo_cents', 'sort']) if (b[k] !== undefined) patch[k] = b[k] === null || b[k] === '' ? null : Math.max(0, Math.round(Number(b[k]) || 0));
    for (const k of ['published', 'featured']) if (b[k] !== undefined) patch[k] = !!b[k];
    return patch;
  }
  app.post('/api/admin/products', A, (req, res) => {
    const b = req.body || {};
    if (!b.title) throw httpError(400, 'Dê um nome ao produto.');
    let slug = slugify(b.slug || b.title); while (db.get('SELECT id FROM products WHERE slug = ?', slug)) slug += '-' + crypto.randomBytes(2).toString('hex');
    const p = db.insert('products', { id: newId('pr_'), slug, price_cents: 0, published: false, featured: false, sort: 0, created_at: now(), updated_at: now(), ...productPatch(b) });
    res.status(201).json({ product: pub(db.get('SELECT * FROM products WHERE id = ?', p.id)) });
  });
  app.put('/api/admin/products/:id', A, (req, res) => {
    const p = db.get('SELECT * FROM products WHERE id = ?', req.params.id);
    if (!p) throw httpError(404, 'Produto não encontrado.');
    const patch = productPatch(req.body || {});
    if (req.body?.slug) { const s = slugify(req.body.slug); if (s !== p.slug && db.get('SELECT id FROM products WHERE slug = ?', s)) throw httpError(409, 'Já existe um produto com esse endereço.'); patch.slug = s; }
    if (patch.published && !p.file_path) throw httpError(400, 'Envie o arquivo ZIP antes de publicar, senão as clientes compram e não conseguem baixar.');
    db.update('products', p.id, { ...patch, updated_at: now() });
    res.json({ product: pub(db.get('SELECT * FROM products WHERE id = ?', p.id)) });
  });
  app.post('/api/admin/products/:id/cover', A, upImg.single('file'), wrap(async (req, res) => {
    const p = db.get('SELECT * FROM products WHERE id = ?', req.params.id);
    if (!p || !req.file) throw httpError(400, 'Envie uma imagem.');
    const name = p.id + '-' + Date.now().toString(36) + '.webp';
    try { await sharp(req.file.path).rotate().resize(1200, 1500, { fit: 'cover' }).webp({ quality: 86 }).toFile(path.join(dirs.media, name)); }
    catch { throw httpError(400, 'Não consegui ler essa imagem. Envie JPG, PNG ou WEBP.'); }
    finally { fs.rmSync(req.file.path, { force: true }); }
    if (p.cover && p.cover.startsWith('/midia/')) fs.rmSync(path.join(dirs.media, path.basename(p.cover)), { force: true });
    db.update('products', p.id, { cover: '/midia/' + name, updated_at: now() });
    res.json({ product: pub(db.get('SELECT * FROM products WHERE id = ?', p.id)) });
  }));
  app.post('/api/admin/products/:id/file', A, upZip.single('file'), (req, res) => {
    const p = db.get('SELECT * FROM products WHERE id = ?', req.params.id);
    if (!p || !req.file) throw httpError(400, 'Envie o arquivo.');
    const head = Buffer.alloc(4); const fd = fs.openSync(req.file.path, 'r'); fs.readSync(fd, head, 0, 4, 0); fs.closeSync(fd);
    const isZip = head[0] === 0x50 && head[1] === 0x4b;
    const isPdf = head.toString('latin1') === '%PDF';
    if (!isZip && !isPdf) { fs.rmSync(req.file.path, { force: true }); throw httpError(400, 'Envie um arquivo .zip (ou .pdf).'); }
    const stored = p.id + '-' + Date.now().toString(36) + (isZip ? '.zip' : '.pdf');
    fs.renameSync(req.file.path, path.join(dirs.files, stored));
    if (p.file_path) fs.rmSync(path.join(dirs.files, p.file_path), { force: true });
    const original = String(req.file.originalname || '').replace(/[^\w.\- ]+/g, '').trim() || stored;
    db.update('products', p.id, { file_path: stored, file_name: original, file_size: req.file.size, updated_at: now() });
    res.json({ product: pub(db.get('SELECT * FROM products WHERE id = ?', p.id)) });
  });
  app.delete('/api/admin/products/:id', A, (req, res) => {
    const p = db.get('SELECT * FROM products WHERE id = ?', req.params.id);
    if (!p) throw httpError(404, 'Produto não encontrado.');
    const sold = db.all("SELECT items FROM orders WHERE status = 'pago'").some((o) => o.items.some((i) => i.product_id === p.id));
    if (sold) { db.update('products', p.id, { published: false, updated_at: now() }); return res.json({ ok: true, hidden: true, message: 'Este produto já foi vendido: ele saiu da loja, mas continua disponível para quem comprou.' }); }
    if (p.file_path) fs.rmSync(path.join(dirs.files, p.file_path), { force: true });
    db.run('DELETE FROM products WHERE id = ?', p.id);
    res.json({ ok: true });
  });

  app.get('/api/admin/orders', A, (req, res) => {
    const where = req.query.status ? 'WHERE o.status = ?' : '';
    const args = req.query.status ? [req.query.status] : [];
    res.json({ orders: db.all(`SELECT o.*, u.email, u.name FROM orders o LEFT JOIN users u ON u.id = o.user_id ${where} ORDER BY o.created_at DESC LIMIT 500`, ...args) });
  });
  app.patch('/api/admin/orders/:id', A, (req, res) => {
    const st = req.body?.status;
    if (!['pago', 'cancelado', 'reembolsado', 'pendente'].includes(st)) throw httpError(400, 'Situação inválida.');
    if (st === 'pago') markPaid(req.params.id, 'manual', 'manual');
    else db.update('orders', req.params.id, { status: st });
    res.json({ order: db.get('SELECT * FROM orders WHERE id = ?', req.params.id) });
  });
  app.get('/api/admin/customers', A, (req, res) => {
    const users = db.all("SELECT id, email, name, role, created_at FROM users ORDER BY created_at DESC LIMIT 1000");
    const paid = db.all("SELECT user_id, total_cents FROM orders WHERE status = 'pago'");
    res.json({ customers: users.map((u) => { const mine = paid.filter((o) => o.user_id === u.id); return { ...u, orders: mine.length, spent: mine.reduce((a, o) => a + o.total_cents, 0) }; }) });
  });
  app.get('/api/admin/coupons', A, (req, res) => res.json({ coupons: db.all('SELECT * FROM coupons ORDER BY created_at DESC') }));
  app.post('/api/admin/coupons', A, (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 3) throw httpError(400, 'O código precisa ter pelo menos 3 letras ou números.');
    if (db.get('SELECT code FROM coupons WHERE code = ?', code)) throw httpError(409, 'Esse cupom já existe.');
    const kind = b.kind === 'valor' ? 'valor' : 'pct';
    const value = Math.round(Number(b.value) || 0);
    if (value <= 0 || (kind === 'pct' && value > 100)) throw httpError(400, 'Valor do desconto inválido.');
    res.status(201).json({ coupon: db.insert('coupons', { code, kind, value, expires: b.expires || null, max_uses: b.max_uses ? Math.round(b.max_uses) : null, uses: 0, active: true, created_at: now() }) });
  });
  app.put('/api/admin/coupons/:code', A, (req, res) => { db.update('coupons', req.params.code, { active: !!req.body?.active }, 'code'); res.json({ coupon: db.get('SELECT * FROM coupons WHERE code = ?', req.params.code) }); });
  app.delete('/api/admin/coupons/:code', A, (req, res) => { db.run('DELETE FROM coupons WHERE code = ?', req.params.code); res.json({ ok: true }); });

  const SETTING_KEYS = ['store_name', 'tagline', 'about', 'instagram', 'whatsapp', 'contact_email', 'download_limit'];
  app.get('/api/admin/settings', A, (req, res) => {
    const t = settings.get('mp_access_token') || process.env.MP_ACCESS_TOKEN || '';
    res.json({ settings: Object.fromEntries(SETTING_KEYS.map((k) => [k, settings.get(k)])), mp: t ? { configured: true, masked: t.slice(0, 8) + '••••' + t.slice(-4), test: t.startsWith('TEST-') } : { configured: false }, paymentMode: pay.mode() });
  });
  app.put('/api/admin/settings', A, (req, res) => {
    for (const k of SETTING_KEYS) if (req.body?.[k] !== undefined) settings.set(k, String(req.body[k]).slice(0, 4000));
    if (req.body?.mp_access_token !== undefined) settings.set('mp_access_token', String(req.body.mp_access_token).trim() || null);
    res.json({ ok: true, paymentMode: pay.mode() });
  });

  // ---------- site ----------
  app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
  app.get(/^\/(?!api\/|dl\/|midia\/).*/, (req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));
  app.use((err, req, res, next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Arquivo grande demais.' });
    if (res.headersSent) return res.end();
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Algo deu errado. Tente de novo.' : err.message });
  });

  return { app, db, settings, close: () => db.close(), dataDir };
}

