// Testes: textos TikTok Shop, tirar fundo, paleta de cores e campanhas.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import AdmZip from 'adm-zip';
import { startTestServer, uploadRef } from './helpers.js';
import { createCopyService } from '../server/services/copy.js';
import { extractPalette, nameColor } from '../server/services/palette.js';
import { localAvailable, composeBackground } from '../server/services/background.js';

let t;
const realFetch = globalThis.fetch;
before(async () => { t = await startTestServer(); });
after(async () => { await t.stop(); });
afterEach(() => { globalThis.fetch = realFetch; });

// foto sintética: vestido rosa no centro, fundo claro acinzentado
const dressPhoto = () => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500">
  <rect width="100%" height="100%" fill="#EEF2F5"/><ellipse cx="200" cy="110" rx="55" ry="65" fill="#D9A58A"/>
  <path d="M110 200 Q200 160 290 200 L330 490 L70 490 Z" fill="#E98AAA"/></svg>`)).png().toBuffer();

test('paleta detecta a cor da peça e ignora o fundo', async () => {
  const colors = await extractPalette(await dressPhoto());
  assert.ok(colors.length >= 1);
  assert.match(colors[0].name, /Rosa|Pink|Rosé/, JSON.stringify(colors));
  assert.ok(!colors.slice(0, 1).some((c) => /Branco|Cinza claro|Off-white/.test(c.name)));
  assert.equal(nameColor('#C8A2C8'), 'Lilás');
  const id = await uploadRef(t.api, await dressPhoto());
  const r = await t.api('POST', '/api/palette', { assetId: id });
  assert.match(r.body.colors[0].name, /Rosa|Pink|Rosé/);
});

test('compor fundo: branco e com sombra', async () => {
  const cut = await sharp({ create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp({ create: { width: 40, height: 60, channels: 4, background: '#E98AAA' } }).png().toBuffer(), left: 30, top: 20 }]).png().toBuffer();
  const white = await sharp(await composeBackground(cut, { background: 'branco' })).raw().toBuffer();
  assert.deepEqual([...white.slice(0, 3)], [255, 255, 255]);
  const tr = await sharp(await composeBackground(cut, { background: 'transparente', shadow: true })).raw().toBuffer({ resolveWithObject: true });
  assert.equal(tr.info.channels, 4);
  assert.equal(tr.data[3], 0); // canto continua transparente
});

test('tirar fundo local pela API (se o módulo estiver instalado)', { skip: !(await localAvailable()) && 'módulo local não instalado' }, async () => {
  const id = await uploadRef(t.api, await dressPhoto());
  const r = await t.api('POST', '/api/edit?wait=1&timeout=120', { params: { sourceImageId: id, tool: 'fundo', toolOptions: { method: 'local', background: 'transparente' } } });
  assert.equal(r.body.batch.counts.concluido, 1, JSON.stringify(r.body.batch.jobs[0].error));
  const img = (await t.api('GET', `/api/images/${r.body.batch.jobs[0].image_id}/file`)).body;
  const { data, info } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
  const a = (x, y) => data[(y * info.width + x) * 4 + 3];
  assert.equal(a(3, 3), 0);
  assert.ok(a(200, 400) > 200);
});

test('textos TikTok Shop (simulado) são salvos e ligados à imagem', async () => {
  const g = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'mock' } });
  const imageId = g.body.batch.jobs[0].image_id;
  const r = await t.api('POST', '/api/copy', { imageId, provider: 'mock', productName: 'Conjunto Lia', color: 'rosa', tone: 'fofo' });
  assert.equal(r.status, 201);
  const tx = r.body.item.data.texts;
  assert.ok(tx.titulo.length <= 120);
  assert.ok(tx.hashtags.every((h) => h.startsWith('#') && h === h.toLowerCase()));
  const list = await t.api('GET', `/api/copy?imageId=${imageId}`);
  assert.equal(list.body.items.length, 1);
});

test('textos: formato dos pedidos ao Gemini e à OpenAI e limpeza do título', async () => {
  const store = { readRef: () => Buffer.alloc(0) };
  const img = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#fce' } }).png().toBuffer();
  store.readRef = () => img;
  const keys = { gemini: 'G', openai: 'O' };
  const settings = { get: () => ({ textProvider: 'auto', textModel: { gemini: 'gemini-2.5-flash', openai: 'gpt-4.1-mini' } }), getKey: (p) => keys[p] };
  const svc = createCopyService({ store, settings });
  const answer = { titulo: '🌸 Conjunto   Lia ✨', hashtags: ['Moda Feminina', '#Provador'], legenda: 'x' };
  let req;
  globalThis.fetch = async (url, opts) => { req = { url, opts, body: JSON.parse(opts.body) }; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] })); };
  const r = await svc.generate({ imageId: 'i_x', productName: 'Conjunto Lia' });
  assert.equal(r.provider, 'gemini');
  assert.match(req.url, /gemini-2\.5-flash:generateContent/);
  assert.equal(req.body.generationConfig.responseMimeType, 'application/json');
  assert.ok(req.body.contents[0].parts[0].inlineData);
  assert.match(req.body.contents[0].parts[1].text, /NUNCA invente material/);
  assert.equal(r.texts.titulo, 'Conjunto Lia');
  assert.deepEqual(r.texts.hashtags, ['#modafeminina', '#provador']);
  keys.gemini = '';
  globalThis.fetch = async (url, opts) => { req = { url, opts, body: JSON.parse(opts.body) }; return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] })); };
  const r2 = await svc.generate({ imageId: 'i_x' });
  assert.equal(r2.provider, 'openai');
  assert.match(req.url, /chat\/completions/);
  assert.equal(req.body.response_format.type, 'json_object');
  assert.equal(req.body.messages[0].content[1].type, 'image_url');
  keys.openai = '';
  await assert.rejects(svc.generate({}), /cadastre uma chave/);
});

test('campanhas são salvas na biblioteca', async () => {
  const r = await t.api('POST', '/api/items', { type: 'campanha', name: 'Verão Rosa', data: { studio: { photoStyle: 'pastel', aspect: '9:16' }, batch: { views: ['frente', 'costas'] } } });
  assert.equal(r.status, 201);
  const l = await t.api('GET', '/api/items?type=campanha');
  assert.equal(l.body.items[0].data.studio.photoStyle, 'pastel');
});
