import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGenerationPrompt, buildEditPrompt, orderRefs } from '../server/prompt/builder.js';
import { randomEnvironment } from '../server/prompt/environments.js';
import { planCombinations } from '../server/services/planner.js';
import { estimateCost } from '../server/providers/pricing.js';
import { dimsFor } from '../server/services/images.js';

test('prompt traz estilo light & airy, fidelidade e evita pele plástica', () => {
  const { prompt, refList } = buildGenerationPrompt({
    refs: { roupa: ['a_1'], modelo: ['a_2'] },
    model: { bodyType: 'curvilinea', skinTone: 'morena', framing: 'pescoco', view: 'frente', pose: 'espelho' },
    environment: { description: 'bright bedroom', custom: { curtains: 'sheer linen' } },
    product: { name: 'Conjunto Lia', color: { name: 'rosa', hex: '#F4C2D7' } },
  });
  assert.match(prompt, /Light and airy photography/);
  assert.match(prompt, /PRODUCT FIDELITY/);
  assert.match(prompt, /plastic or waxy skin/);
  assert.match(prompt, /neck down/);
  assert.match(prompt, /adult woman/);
  assert.match(prompt, /curtains: sheer linen/);
  assert.match(prompt, /image 1 = CLOTHING/);
  assert.match(prompt, /image 2 = MODEL/);
  assert.equal(refList.length, 2);
});

test('vista de costas sem foto das costas gera aviso de limitação', () => {
  const r = buildGenerationPrompt({ refs: { roupa: ['a_1'] }, model: { view: 'costas' } });
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /COSTAS/);
  const ok = buildGenerationPrompt({ refs: { roupa: ['a_1'], roupa_costas: ['a_2'] }, model: { view: 'costas' } });
  assert.equal(ok.warnings.length, 0);
});

test('prompt de edição: troca de cor com hex e travas', () => {
  const r = buildEditPrompt({ tool: 'cor', toolOptions: { color: 'lavanda', hex: '#D9C8F0' }, locks: { modelo: true, ambiente: true } });
  assert.match(r.prompt, /#D9C8F0/);
  assert.match(r.prompt, /KEEP UNCHANGED/);
  assert.match(r.prompt, /image 1/);
});

test('ordem das referências segue os papéis', () => {
  const l = orderRefs({ ambiente: ['e'], roupa: ['r'], modelo: ['m'] });
  assert.deepEqual(l.map((x) => x.id), ['r', 'm', 'e']);
});

test('ambiente inédito aleatório tem todos os campos', () => {
  const e = randomEnvironment();
  assert.ok(e.name && e.description && e.custom.palette && e.custom.lighting);
});

test('planejador gera produto cartesiano com rótulos e recoloração', () => {
  const fakeDb = { get: () => ({ name: 'X' }) };
  const jobs = planCombinations({
    product: { name: 'Vestido', refs: { roupa: ['a1'] }, colors: [{ name: 'Branco', original: true }, { name: 'Rosa', hex: '#f0c' }, { name: 'Azul', refs: { roupa: ['a9'] } }] },
    modelIds: ['m1', 'm2'], environmentIds: ['e1'], views: ['frente', 'costas'],
  }, fakeDb);
  assert.equal(jobs.length, 3 * 2 * 1 * 2);
  const rosa = jobs.find((j) => j.labels.cor === 'Rosa');
  assert.equal(rosa.params.product.recolor, true);
  const azul = jobs.find((j) => j.labels.cor === 'Azul');
  assert.deepEqual(azul.params.refs.roupa, ['a9']);
  assert.ok(jobs.find((j) => j.labels.angulo === 'Costas').warnings.some((w) => /COSTAS/.test(w)));
});

test('custos e dimensões', () => {
  assert.equal(estimateCost({ model: 'gemini-2.5-flash-image' }), 0.039);
  assert.equal(estimateCost({ model: 'gpt-image-1', quality: 'baixa' }), 0.016);
  assert.equal(estimateCost({ model: 'desconhecido' }), null);
  const d = dimsFor('9:16', '2K');
  assert.equal(d.height, 2048);
  assert.equal(d.width % 16, 0);
});
