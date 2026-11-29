// Verifica o formato das requisições enviadas a cada provedor real (com fetch simulado).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { gemini } from '../server/providers/gemini.js';
import { openai } from '../server/providers/openai.js';
import { flux } from '../server/providers/flux.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const png = (w = 64, h = 64) => sharp({ create: { width: w, height: h, channels: 3, background: '#fce' } }).png().toBuffer();
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });

test('Gemini: referências inline, proporção nativa, resolução e filtro mínimo', async () => {
  const out = await png();
  let req;
  globalThis.fetch = async (url, opts) => { req = { url, opts, body: JSON.parse(opts.body) }; return json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: out.toString('base64') } }] } }] }); };
  const r = await gemini.run({ key: 'K', model: 'gemini-3-pro-image-preview', prompt: 'P', images: [{ buf: await png() }], aspect: '4:5', resolution: '2K', filter: 'minimo' });
  assert.match(req.url, /gemini-3-pro-image-preview:generateContent$/);
  assert.equal(req.opts.headers['x-goog-api-key'], 'K');
  assert.equal(req.body.generationConfig.imageConfig.aspectRatio, '4:5');
  assert.equal(req.body.generationConfig.imageConfig.imageSize, '2K');
  assert.ok(req.body.contents[0].parts[0].inlineData.data);
  assert.equal(req.body.contents[0].parts.at(-1).text, 'P');
  assert.ok(req.body.safetySettings.every((s) => s.threshold === 'BLOCK_ONLY_HIGH'));
  assert.equal(r.images.length, 1);
});

test('Gemini: bloqueio vira mensagem clara; 429 é recuperável', async () => {
  globalThis.fetch = async () => json({ promptFeedback: { blockReason: 'SAFETY' } });
  await assert.rejects(gemini.run({ key: 'K', model: 'gemini-2.5-flash-image', prompt: 'x', aspect: '9:16' }), /SAFETY/);
  globalThis.fetch = async () => json({ error: { message: 'quota' } }, 429);
  await assert.rejects(gemini.run({ key: 'K', model: 'gemini-2.5-flash-image', prompt: 'x', aspect: '9:16' }), (e) => e.retryable === true);
});

test('OpenAI: geração sem referência usa /generations e recorta para 9:16', async () => {
  const out = await png(1024, 1536);
  let req;
  globalThis.fetch = async (url, opts) => { req = { url, body: JSON.parse(opts.body), opts }; return json({ data: [{ b64_json: out.toString('base64') }] }); };
  const r = await openai.run({ key: 'K', model: 'gpt-image-1.5', prompt: 'P', aspect: '9:16', quality: 'alta', filter: 'minimo' });
  assert.match(req.url, /\/images\/generations$/);
  assert.equal(req.opts.headers.authorization, 'Bearer K');
  assert.equal(req.body.size, '1024x1536');
  assert.equal(req.body.quality, 'high');
  assert.equal(req.body.moderation, 'low');
  const m = await sharp(r.images[0]).metadata();
  assert.ok(Math.abs(m.width / m.height - 9 / 16) < 0.01);
});

test('OpenAI: edição multipart com várias imagens, máscara e input_fidelity', async () => {
  const out = await png(1024, 1024);
  let fd;
  globalThis.fetch = async (url, opts) => { fd = opts.body; assert.match(url, /\/images\/edits$/); return json({ data: [{ b64_json: out.toString('base64') }] }); };
  await openai.run({ key: 'K', model: 'gpt-image-1', prompt: 'P', images: [{ buf: await png() }, { buf: await png() }], mask: await png(), aspect: '1:1', quality: 'media' });
  assert.equal(fd.getAll('image[]').length, 2);
  assert.ok(fd.get('mask'));
  assert.equal(fd.get('input_fidelity'), 'high');
  assert.equal(fd.get('quality'), 'medium');
});

test('FLUX.2: várias referências, dimensões múltiplas de 16 e polling', async () => {
  const out = await png();
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.endsWith('/flux-2-pro')) return json({ id: 'x1', polling_url: 'https://api.bfl.ai/v1/get_result?id=x1' });
    if (url.includes('get_result')) return json(calls.filter((c) => c.url.includes('get_result')).length < 2 ? { status: 'Pending' } : { status: 'Ready', result: { sample: 'https://cdn/x.png' } });
    return new Response(out, { status: 200 });
  };
  const r = await flux.run({ key: 'K', model: 'flux-2-pro', prompt: 'P', images: [{ buf: await png() }, { buf: await png() }], aspect: '9:16', resolution: '2K', filter: 'minimo' });
  const body = JSON.parse(calls[0].opts.body);
  assert.equal(calls[0].opts.headers['x-key'], 'K');
  assert.ok(body.input_image && body.input_image_2);
  assert.equal(body.width % 16, 0);
  assert.equal(body.height % 16, 0);
  assert.ok(body.width * body.height <= 4_100_000);
  assert.equal(body.safety_tolerance, 5);
  assert.equal(r.images.length, 1);
});

test('FLUX: conteúdo moderado gera erro não recuperável', async () => {
  globalThis.fetch = async (url) => (url.endsWith('flux-kontext-pro') ? json({ id: 'y', polling_url: 'https://p' }) : json({ status: 'Content Moderated' }));
  await assert.rejects(flux.run({ key: 'K', model: 'flux-kontext-pro', prompt: 'P', aspect: '1:1' }), (e) => /política/.test(e.message) && !e.retryable);
});
