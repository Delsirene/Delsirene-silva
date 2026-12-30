import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const realFetch = globalThis.fetch;
let ctx, base, dataDir;
const ZIP = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('conteudo do pack')]);

class Client {
  constructor() { this.cookie = ''; }
  async req(method, url, body, isForm) {
    const headers = this.cookie ? { cookie: this.cookie } : {};
    if (body && !isForm) headers['content-type'] = 'application/json';
    const r = await realFetch(base + url, { method, headers, body: isForm ? body : body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, body: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()), headers: r.headers };
  }
}
const form = (name, buf, fname) => { const f = new FormData(); f.append('file', new Blob([buf]), fname); return f; };

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loja-'));
  ctx = createApp({ dataDir, adminEmail: 'dona@lumi.com', secureCookies: false });
  const server = await new Promise((r) => { const s = ctx.app.listen(0, () => r(s)); });
  base = `http://127.0.0.1:${server.address().port}`;
  ctx.server = server;
});
after(() => { ctx.server.close(); ctx.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
afterEach(() => { globalThis.fetch = realFetch; });

const admin = new Client(), cliente = new Client(), outra = new Client();
let produto;

test('contas: cadastro, papel de administradora, senha errada e sair', async () => {
  assert.equal((await admin.req('POST', '/api/auth/register', { email: 'dona@lumi.com', name: 'Dona', password: 'senhaforte1' })).body.user.role, 'admin');
  assert.equal((await cliente.req('POST', '/api/auth/register', { email: 'ana@ex.com', name: 'Ana', password: 'senhaforte2' })).body.user.role, 'cliente');
  assert.equal((await outra.req('POST', '/api/auth/register', { email: 'bia@ex.com', password: 'curta' })).status, 400);
  assert.equal((await outra.req('POST', '/api/auth/register', { email: 'bia@ex.com', password: 'senhaforte3' })).status, 201);
  const x = new Client();
  assert.equal((await x.req('POST', '/api/auth/login', { email: 'ana@ex.com', password: 'errada123' })).status, 401);
  assert.equal((await x.req('POST', '/api/auth/login', { email: 'ANA@ex.com', password: 'senhaforte2' })).status, 200);
  await x.req('POST', '/api/auth/logout');
  assert.equal((await x.req('GET', '/api/me')).body.user, null);
  const row = ctx.db.get("SELECT pass_hash FROM users WHERE email = 'ana@ex.com'");
  assert.ok(row.pass_hash.startsWith('scrypt$') && !row.pass_hash.includes('senhaforte2'));
});

test('painel só para a administradora', async () => {
  assert.equal((await cliente.req('GET', '/api/admin/stats')).status, 403);
  assert.equal((await new Client().req('GET', '/api/admin/orders')).status, 403);
  assert.equal((await admin.req('GET', '/api/admin/stats')).status, 200);
});

test('produto: exemplos são rascunho, não publica sem arquivo, envia ZIP e capa e publica', async () => {
  assert.equal((await cliente.req('GET', '/api/products')).body.products.length, 0);
  const c = await admin.req('POST', '/api/admin/products', { title: 'Pack Ambientes Teste', price_cents: 2990, promo_cents: 1990, category: 'Prompts' });
  produto = c.body.product;
  assert.equal((await admin.req('PUT', `/api/admin/products/${produto.id}`, { published: true })).status, 400);
  assert.equal((await admin.req('POST', `/api/admin/products/${produto.id}/file`, form('file', Buffer.from('nao e zip'), 'x.txt'), true)).status, 400);
  const up = await admin.req('POST', `/api/admin/products/${produto.id}/file`, form('file', ZIP, 'pack-ambientes.zip'), true);
  assert.equal(up.body.product.has_file, true);
  assert.ok(!('file_path' in up.body.product), 'caminho do arquivo nunca vai para o navegador');
  const png = fs.readFileSync(path.join(ctx.dataDir, 'midia', fs.readdirSync(path.join(ctx.dataDir, 'midia'))[0]));
  assert.ok((await admin.req('POST', `/api/admin/products/${produto.id}/cover`, form('file', png, 'capa.webp'), true)).body.product.cover.startsWith('/midia/'));
  assert.equal((await admin.req('PUT', `/api/admin/products/${produto.id}`, { published: true })).status, 200);
  const lista = (await new Client().req('GET', '/api/products')).body.products;
  assert.equal(lista.length, 1);
  assert.equal((await new Client().req('GET', `/api/products/${produto.slug}`)).body.product.promo_cents, 1990);
});

test('compra no modo teste, cupom, biblioteca e download protegido', async () => {
  assert.equal((await admin.req('POST', '/api/admin/coupons', { code: 'lumi10', kind: 'pct', value: 10 })).status, 201);
  const chk = await cliente.req('POST', '/api/coupons/check', { items: [produto.id], coupon: 'LUMI10' });
  assert.equal(chk.body.total, 1791);
  assert.equal((await cliente.req('POST', '/api/coupons/check', { items: [produto.id], coupon: 'NAOEXISTE' })).status, 400);
  assert.equal((await new Client().req('POST', '/api/orders', { items: [produto.id] })).status, 401);
  const o = await cliente.req('POST', '/api/orders', { items: [produto.id], coupon: 'lumi10' });
  assert.equal(o.status, 201);
  assert.match(o.body.checkoutUrl, /teste=1/);
  // antes de pagar: sem download
  assert.equal((await cliente.req('POST', `/api/library/${produto.id}/link`)).status, 403);
  assert.equal((await outra.req('POST', `/api/orders/${o.body.order.id}/simular-pagamento`)).status, 404);
  assert.equal((await cliente.req('POST', `/api/orders/${o.body.order.id}/simular-pagamento`)).body.order.status, 'pago');
  assert.equal(ctx.db.get("SELECT uses FROM coupons WHERE code = 'LUMI10'").uses, 1);
  const lib = await cliente.req('GET', '/api/library');
  assert.equal(lib.body.items.length, 1);
  const link = await cliente.req('POST', `/api/library/${produto.id}/link`);
  const dl = await new Client().req('GET', link.body.url); // o link funciona sozinho por 10 min
  assert.equal(dl.status, 200);
  assert.deepEqual(dl.body, ZIP);
  assert.match(dl.headers.get('content-disposition'), /pack-ambientes\.zip/);
  const falso = link.body.url.slice(0, -3) + 'abc';
  assert.equal((await new Client().req('GET', falso)).status, 410);
  assert.equal((await outra.req('POST', `/api/library/${produto.id}/link`)).status, 403);
  assert.equal((await cliente.req('POST', '/api/orders', { items: [produto.id] })).status, 409, 'não compra duas vezes');
  const st = (await admin.req('GET', '/api/admin/stats')).body;
  assert.equal(st.total, 1791);
  assert.equal(st.downloads, 1);
});

test('Mercado Pago: preferência com o total certo e confirmação consultando a API', async () => {
  ctx.settings.set('mp_access_token', 'TEST-123');
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.endsWith('/checkout/preferences')) return new Response(JSON.stringify({ id: 'pref1', init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref1' }), { status: 201 });
    if (url.includes('/v1/payments/pay-ok')) return new Response(JSON.stringify({ id: 'pay-ok', status: 'approved', external_reference: global.__oid, transaction_amount: 29.9 }));
    if (url.includes('/v1/payments/pay-baixo')) return new Response(JSON.stringify({ id: 'pay-baixo', status: 'approved', external_reference: global.__oid, transaction_amount: 1 }));
    return new Response('{}', { status: 404 });
  };
  const p2 = (await admin.req('POST', '/api/admin/products', { title: 'Kit Provador', price_cents: 2990 })).body.product;
  await admin.req('POST', `/api/admin/products/${p2.id}/file`, form('file', ZIP, 'kit.zip'), true);
  await admin.req('PUT', `/api/admin/products/${p2.id}`, { published: true });
  const o = await outra.req('POST', '/api/orders', { items: [p2.id] });
  global.__oid = o.body.order.id;
  assert.match(o.body.checkoutUrl, /mercadopago/);
  const pref = JSON.parse(calls.find((c) => c.url.endsWith('/checkout/preferences')).opts.body);
  assert.equal(pref.external_reference, o.body.order.id);
  assert.equal(pref.items.reduce((a, i) => a + i.unit_price, 0), 29.9);
  assert.equal(calls[0].opts.headers.authorization, 'Bearer TEST-123');
  // aviso com valor menor que o pedido não libera
  await new Client().req('POST', '/api/webhooks/mercadopago', { type: 'payment', data: { id: 'pay-baixo' } });
  assert.equal(ctx.db.get('SELECT status FROM orders WHERE id = ?', o.body.order.id).status, 'pendente');
  // aviso verdadeiro libera
  await new Client().req('POST', '/api/webhooks/mercadopago', { type: 'payment', data: { id: 'pay-ok' } });
  assert.equal(ctx.db.get('SELECT status FROM orders WHERE id = ?', o.body.order.id).status, 'pago');
  assert.equal((await outra.req('POST', `/api/orders/${o.body.order.id}/simular-pagamento`)).status, 403, 'sem simulação com Mercado Pago ligado');
  ctx.settings.set('mp_access_token', null);
});

test('produto vendido não é apagado: só sai da loja', async () => {
  const r = await admin.req('DELETE', `/api/admin/products/${produto.id}`);
  assert.equal(r.body.hidden, true);
  assert.equal((await new Client().req('GET', `/api/products/${produto.slug}`)).status, 404);
  assert.equal((await cliente.req('POST', `/api/library/${produto.id}/link`)).status, 200, 'quem comprou continua baixando');
});

test('produto grátis vai direto para a biblioteca', async () => {
  const g = (await admin.req('POST', '/api/admin/products', { title: 'Planner grátis', price_cents: 0 })).body.product;
  await admin.req('POST', `/api/admin/products/${g.id}/file`, form('file', Buffer.from('%PDF-1.4 planner'), 'planner.pdf'), true);
  await admin.req('PUT', `/api/admin/products/${g.id}`, { published: true });
  const o = await outra.req('POST', '/api/orders', { items: [g.id] });
  assert.equal(o.body.order.status, 'pago');
  assert.equal(o.body.checkoutUrl, null);
});
