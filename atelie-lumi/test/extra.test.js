import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';
import fs from 'node:fs';
import path from 'node:path';
import { startTestServer, samplePng, uploadRef } from './helpers.js';

let t;
before(async () => { t = await startTestServer(); });
after(async () => { await t.stop(); });

test('gerar as 3 vistas de uma vez avisa sobre costas sem foto', async () => {
  const ref = await uploadRef(t.api, await samplePng());
  const g = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'mock', refs: { roupa: [ref] } } });
  const src = g.body.batch.jobs[0].image_id;
  const r = await t.api('POST', '/api/edit/angles?wait=1', { params: { provider: 'mock', sourceImageId: src } });
  assert.equal(r.body.batch.counts.concluido, 3);
  const costas = r.body.batch.jobs.find((j) => j.labels.angulo === 'costas');
  assert.ok(costas.warnings.some((w) => /COSTAS/.test(w)));
});

test('prévia mostra custo e avisos sem gerar', async () => {
  const before = (await t.api('GET', '/api/images?limit=1')).body.total;
  const pv = await t.api('POST', '/api/preview', { params: { provider: 'gemini', model_id: 'gemini-3-pro-image-preview', resolution: '4K', refs: { roupa: ['a_x'] }, model: { view: 'costas' } } });
  assert.ok(pv.body.cost.usd >= 0.24);
  assert.ok(pv.body.cost.brl > pv.body.cost.usd);
  assert.ok(pv.body.warnings.length >= 1);
  assert.equal((await t.api('GET', '/api/images?limit=1')).body.total, before);
});

test('ZIP de imagens selecionadas e documentação da API', async () => {
  const g = await t.api('POST', '/api/generate?wait=1', { params: { provider: 'mock' }, variations: 2 });
  const ids = g.body.batch.jobs.map((j) => j.image_id);
  const zip = await t.api('GET', `/api/images/zip?ids=${ids.join(',')}`);
  assert.equal(new AdmZip(zip.body).getEntries().filter((e) => e.entryName.endsWith('.png')).length, 2);
  const docs = await t.api('GET', '/api/docs');
  assert.match(docs.body.toString(), /API interna/);
});

test('importação de backup ignora caminhos maliciosos (zip-slip)', async () => {
  const z = new AdmZip();
  z.addFile('backup.json', Buffer.from(JSON.stringify({ app: 'atelie-lumi', version: 1 })));
  z.addFile('images/../../fora.txt', Buffer.from('x'));
  z.addFile('outra/coisa.txt', Buffer.from('x'));
  const fd = new FormData();
  fd.append('file', new Blob([z.toBuffer()]), 'b.zip');
  const r = await t.api('POST', '/api/backup/import', fd);
  assert.equal(r.status, 200);
  assert.ok(!fs.existsSync(path.join(t.dataDir, '..', 'fora.txt')));
  assert.ok(!fs.existsSync(path.join(t.dataDir, 'outra')));
});

test('arquivo que não é backup é recusado', async () => {
  const fd = new FormData();
  fd.append('file', new Blob([JSON.stringify({ foo: 1 })]), 'x.json');
  const r = await t.api('POST', '/api/backup/import', fd);
  assert.equal(r.status, 400);
});
