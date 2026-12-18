import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import AdmZip from 'adm-zip';
import { startTestServer, samplePng, uploadRef } from './helpers.js';

let t;
before(async () => { t = await startTestServer(); });
after(async () => { await t.stop(); });

test('meta e biblioteca semeada', async () => {
  const m = await t.api('GET', '/api/meta');
  assert.ok(m.body.aspects['9:16']);
  assert.ok(m.body.providers.find((p) => p.id === 'gemini'));
  const envs = await t.api('GET', '/api/items?type=ambiente');
  assert.ok(envs.body.items.length >= 30);
  const models = await t.api('GET', '/api/items?type=modelo');
  assert.ok(models.body.items.length >= 5);
});

test('chaves de API ficam mascaradas e criptografadas', async () => {
  await t.api('PUT', '/api/settings/keys', { provider: 'openai', key: 'sk-test-1234567890abcd' });
  const s = await t.api('GET', '/api/settings');
  assert.equal(s.body.keys.openai.configured, true);
  assert.ok(!JSON.stringify(s.body).includes('sk-test-1234567890abcd'));
  const raw = t.db.get("SELECT value FROM settings WHERE key = 'key:openai'").value;
  assert.ok(!raw.includes('sk-test'));
  assert.equal(t.settings.getKey('openai'), 'sk-test-1234567890abcd');
});

test('geração avulsa com referência, proporção 9:16 e recuperação de parâmetros', async () => {
  const ref = await uploadRef(t.api, await samplePng());
  const r = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'mock', aspect: '9:16', refs: { roupa: [ref] }, userPrompt: 'modelo no quarto' }, variations: 2 });
  assert.equal(r.status, 202);
  assert.equal(r.body.batch.counts.concluido, 2);
  const imgs = await t.api('GET', `/api/images?batch=${r.body.batch.id}`);
  assert.equal(imgs.body.total, 2);
  const img = imgs.body.images[0];
  assert.equal(img.params.aspect, '9:16');
  assert.deepEqual(img.params.refs.roupa, [ref]);
  const file = await t.api('GET', `/api/images/${img.id}/file`);
  const meta = await sharp(file.body).metadata();
  assert.ok(Math.abs(meta.width / meta.height - 9 / 16) < 0.02);
  const cmp = await t.api('GET', `/api/images/${img.id}/compare`);
  assert.equal(cmp.body.originals[0].id, ref);
});

test('aprovar/rejeitar, pastas, busca e favoritos', async () => {
  const f = await t.api('POST', '/api/folders', { name: 'Vestidos' });
  const r = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'mock', userPrompt: 'vestido floral único' } });
  const id = (await t.api('GET', `/api/images?batch=${r.body.batch.id}`)).body.images[0].id;
  await t.api('PATCH', `/api/images/${id}`, { review: 'aprovada', favorite: true, folder_id: f.body.folder.id });
  const inFolder = await t.api('GET', `/api/images?folder=${f.body.folder.id}&favorite=1`);
  assert.equal(inFolder.body.images[0].review, 'aprovada');
  const search = await t.api('GET', '/api/images?q=floral');
  assert.ok(search.body.total >= 1);
  const bad = await t.api('PATCH', `/api/images/${id}`, { review: 'talvez' });
  assert.equal(bad.status, 400);
});

test('edição localizada com máscara preserva pixels fora da área', async () => {
  const r = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'mock', aspect: '1:1' } });
  const src = (await t.api('GET', `/api/images?batch=${r.body.batch.id}`)).body.images[0];
  // máscara: só o quadrado central em branco
  const W = src.width, H = src.height;
  const mask = await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } })
    .composite([{ input: await sharp({ create: { width: W / 4, height: H / 4, channels: 3, background: '#fff' } }).png().toBuffer(), left: W / 2, top: H / 2 }]).png().toBuffer();
  const maskId = await uploadRef(t.api, mask, 'mascara');
  const e = await t.api('POST', '/api/edit?wait=1', { params: { provider: 'mock', sourceImageId: src.id, tool: 'remover', toolOptions: { object: 'a bolsa' }, mask: maskId } });
  assert.equal(e.body.batch.counts.concluido, 1);
  const edited = (await t.api('GET', `/api/images?batch=${e.body.batch.id}`)).body.images[0];
  assert.equal(edited.parent_id, src.id);
  assert.equal(edited.kind, 'edicao');
  const a = await sharp((await t.api('GET', `/api/images/${src.id}/file`)).body).raw().toBuffer();
  const b = await sharp((await t.api('GET', `/api/images/${edited.id}/file`)).body).removeAlpha().raw().toBuffer();
  const ch = a.length / (W * H);
  const px = (buf, x, y, c) => buf[(y * W + x) * (buf === a ? ch : 3) + c];
  assert.equal(px(a, 5, 5, 0), px(b, 5, 5, 0)); // canto: intocado
});

test('ampliação local dobra a resolução sem custo', async () => {
  const r = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'mock', aspect: '1:1' } });
  const src = (await t.api('GET', `/api/images?batch=${r.body.batch.id}`)).body.images[0];
  const e = await t.api('POST', '/api/edit?wait=1', { params: { sourceImageId: src.id, tool: 'ampliar', toolOptions: { method: 'local', factor: 2 } } });
  const up = (await t.api('GET', `/api/images?batch=${e.body.batch.id}`)).body.images[0];
  assert.equal(up.width, src.width * 2);
  assert.equal(up.cost, 0);
});

test('lote: combinações, nova tentativa automática, ZIP organizado', async () => {
  const ref = await uploadRef(t.api, await samplePng());
  const envs = (await t.api('GET', '/api/items?type=ambiente')).body.items.slice(0, 2).map((e) => e.id);
  const models = (await t.api('GET', '/api/items?type=modelo')).body.items.slice(0, 1).map((e) => e.id);
  const plan = {
    base: { provider: 'mock', aspect: '4:5', mockFail: 1, mockDelay: 10 },
    product: { name: 'Conjunto Lia', refs: { roupa: [ref] }, colors: [{ name: 'Rosa', original: true }, { name: 'Lilás', hex: '#C8A2C8' }] },
    environmentIds: envs, modelIds: models, views: ['frente', 'lateral'],
  };
  const p = await t.api('POST', '/api/batches/plan', { plan });
  assert.equal(p.body.total, 8);
  t.settings.set({ maxAttempts: 3 });
  const b = await t.api('POST', '/api/batches?wait=1', { plan, name: 'Lia' });
  assert.equal(b.body.batch.counts.concluido, 8, JSON.stringify(b.body.batch.jobs.map((j) => j.error)));
  assert.ok(b.body.batch.jobs.every((j) => j.attempts === 2));
  const zip = await t.api('GET', `/api/batches/${b.body.batch.id}/zip`);
  const entries = new AdmZip(zip.body).getEntries().map((e) => e.entryName);
  assert.ok(entries.includes('metadados.json'));
  assert.ok(entries.some((n) => n.startsWith('conjunto-lia/lilas/')), entries.join('\n'));
  assert.equal(entries.filter((n) => n.endsWith('.png')).length, 8);
});

test('cancelar e tentar novamente', async () => {
  t.settings.set({ concurrency: { mock: 1 } });
  const r = await t.api('POST', '/api/generate', { params: { provider: 'mock', mockDelay: 400 }, variations: 4 });
  const c = await t.api('POST', `/api/batches/${r.body.batch.id}/cancel`);
  const done = await t.queue.waitBatch(r.body.batch.id, 5000);
  assert.ok(done.counts.cancelado >= 3, JSON.stringify(done.counts));
  await t.api('POST', `/api/batches/${r.body.batch.id}/retry`);
  const again = await t.queue.waitBatch(r.body.batch.id, 10000);
  assert.equal(again.counts.concluido, 4);
  t.settings.set({ concurrency: { mock: 4 } });
  assert.ok(c.body.batch);
});

test('erro não recuperável vira status erro com mensagem', async () => {
  const r = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'gemini', model_id: 'gemini-2.5-flash-image' } });
  assert.equal(r.body.batch.counts.erro, 1);
  assert.match(r.body.batch.jobs[0].error, /Chave do Google Gemini/);
});

test('biblioteca: criar ambiente inédito, favoritar, duplicar', async () => {
  const rnd = await t.api('POST', '/api/environments/random', { count: 3 });
  assert.equal(rnd.body.environments.length, 3);
  const env = rnd.body.environments[0];
  const created = await t.api('POST', '/api/items', { type: 'ambiente', name: env.name, category: env.category, data: { description: env.description, custom: env.custom }, favorite: true });
  const dup = await t.api('POST', `/api/items/${created.body.item.id}/duplicate`);
  assert.match(dup.body.item.name, /cópia/);
  const favs = await t.api('GET', '/api/items?type=ambiente&favorite=1');
  assert.ok(favs.body.items.some((i) => i.id === created.body.item.id));
  // usa o ambiente salvo numa geração
  const pv = await t.api('POST', '/api/preview', { params: { provider: 'mock', environmentId: created.body.item.id } });
  assert.ok(pv.body.prompt.includes(env.custom.palette));
});

test('backup exporta e importa em outra instalação', async () => {
  const exp = await t.api('GET', '/api/backup/export');
  const t2 = await startTestServer();
  try {
    const fd = new FormData();
    fd.append('file', new Blob([exp.body], { type: 'application/zip' }), 'backup.zip');
    const imp = await t2.api('POST', '/api/backup/import', fd);
    assert.ok(imp.body.imported.images > 0, JSON.stringify(imp.body));
    const imgs = await t2.api('GET', '/api/images?limit=1');
    const file = await t2.api('GET', `/api/images/${imgs.body.images[0].id}/file`);
    assert.equal(file.status, 200);
  } finally { await t2.stop(); }
});

test('token de acesso protege a API', async () => {
  const t3 = await startTestServer({ appToken: 'segredo123' });
  try {
    assert.equal((await t3.api('GET', '/api/meta')).status, 401);
    assert.equal((await t3.api('GET', '/api/meta', null, { authorization: 'Bearer segredo123' })).status, 200);
    assert.equal((await t3.api('GET', '/api/health')).status, 200);
  } finally { await t3.stop(); }
});
