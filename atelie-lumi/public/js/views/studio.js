// ESTÚDIO: geração por texto + múltiplas referências, modelo, ambiente, produto e estilo.
import { h, toast, modal, select, field, chips, ratioIcon, fold, debounce, fmtCost, store } from '../ui.js';
import { GET, POST, imgThumb } from '../api.js';
import { getMeta, opts, providerModels } from '../state.js';
import { refSlots } from '../components/refs.js';
import { pickEnvironments, coverStyle, envEmoji } from '../components/pickers.js';
import { watchBatch } from '../components/jobs.js';
import { campaignBar, pick, STUDIO_KEYS } from '../components/campaigns.js';
import { detectColors, colorChips } from '../components/extras.js';

const MAIN_ASPECTS = ['9:16', '4:5', '1:1', '16:9'];

export function defaultStudio(meta, settings) {
  return {
    userPrompt: '', aspect: settings?.defaultAspect || '9:16', refs: {}, modelId: null,
    model: { age: '20s', framing: 'corpo_inteiro', view: 'frente', pose: 'em_pe_natural', makeup: 'imperceptivel', accessories: [] },
    environmentId: null, environment: null, photoStyle: 'light_airy',
    product: { name: '', color: { name: '', hex: '' }, notes: '' },
    provider: settings?.defaultProvider || 'gemini', model_id: settings?.defaultModel?.[settings?.defaultProvider || 'gemini'],
    quality: settings?.defaultQuality || 'alta', resolution: '2K', variations: 1, seed: null, locks: {}, folder_id: null, promptOverride: null,
  };
}

export function toParams(s) {
  const p = { ...s };
  delete p.variations;
  if (!p.product?.name && !p.product?.color?.name) delete p.product;
  else if (p.product.color && !p.product.color.name) delete p.product.color;
  if (!Number.isInteger(p.seed)) delete p.seed;
  if (!p.promptOverride) delete p.promptOverride;
  return p;
}

/** Seletor de provedor + modelo de IA, qualidade e resolução (reaproveitado em outras telas). */
export function aiControls(s, onchange) {
  const list = providerModels();
  const cur = list.find((m) => m.provider === s.provider && m.id === s.model_id) || list.find((m) => m.provider === s.provider) || list[0];
  const meta = { quality: [{ id: 'baixa', label: 'Rascunho' }, { id: 'media', label: 'Média' }, { id: 'alta', label: 'Alta' }] };
  const modelSel = h('select', {
    onchange: (e) => { const [p, m] = e.target.value.split('|'); s.provider = p; s.model_id = m; const info = list.find((x) => x.provider === p && x.id === m); if (!info.resolutions.includes(s.resolution)) s.resolution = info.resolutions.at(-1); onchange(true); },
  }, Object.entries(list.reduce((acc, m) => ((acc[m.providerLabel] ||= []).push(m), acc), {})).map(([g, ms]) => h('optgroup', { label: g + (ms[0].configured ? '' : ' (sem chave)') },
    ms.map((m) => h('option', { value: `${m.provider}|${m.id}`, selected: m === cur }, m.label)))));
  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    field('Provedor e modelo de IA', modelSel),
    !cur?.configured ? h('div.warn-box', 'Este provedor ainda não tem chave de API. Cadastre em ', h('a', { href: '#/config' }, 'Ajustes'), '.') : null,
    h('div.grid2',
      field('Qualidade', select(meta.quality, s.quality, (v) => { s.quality = v || 'alta'; onchange(); }, { empty: null })),
      field('Resolução', select((cur?.resolutions || ['1K']).map((r) => ({ id: r, label: r })), s.resolution, (v) => { s.resolution = v; onchange(); }, { empty: null }))));
}

export function locksControl(locks, onchange) {
  const L = [['modelo', '🔒 Modelo'], ['roupa', '🔒 Roupa'], ['ambiente', '🔒 Ambiente'], ['iluminacao', '🔒 Iluminação'], ['pose', '🔒 Pose'], ['enquadramento', '🔒 Enquadramento']];
  return chips(L.map(([id, label]) => ({ id, label })), Object.keys(locks).filter((k) => locks[k]), (v) => { for (const [k] of L) locks[k] = v.includes(k); onchange(); }, { multi: true });
}

export async function renderStudio(root) {
  const meta = await getMeta();
  const { settings } = await GET('/api/settings');
  let s = store.get('studio', null) || defaultStudio(meta, settings);
  const reuse = sessionStorage.getItem('lumi.reuse');
  if (reuse) { s = { ...defaultStudio(meta, settings), ...JSON.parse(reuse), variations: 1 }; sessionStorage.removeItem('lumi.reuse'); }
  const [{ items: models }, { items: prompts }, { folders }] = await Promise.all([GET('/api/items?type=modelo'), GET('/api/items?type=prompt'), GET('/api/folders')]);
  let envItem = s.environmentId ? (await GET(`/api/items/${s.environmentId}`).catch(() => null))?.item : null;

  const save = () => store.set('studio', s);
  const costEl = h('div.cost', '…');
  const warnEl = h('div');
  const refreshPreview = debounce(async () => {
    try {
      const pv = await POST('/api/preview', { params: toParams(s) });
      costEl.textContent = fmtCost(pv.cost) + (s.variations > 1 ? ` × ${s.variations}` : '');
      warnEl.replaceChildren(pv.warnings.length ? h('div.warn-box', pv.warnings.map((w) => h('div', '⚠️ ', w))) : '');
    } catch (e) { costEl.textContent = ''; }
  }, 350);
  const changed = (rerender) => { s.promptOverride = null; save(); refreshPreview(); if (rerender) render(); };

  const form = h('div');
  const colorBox = h('div');
  const results = h('div.gallery', { id: 'studioResults' });
  const resultsCard = h('div.card.results', h('div.card-title', h('h3', h('span.dot', '🖼️'), 'Resultados'), h('a.btn.sm.ghost', { href: '#/galeria' }, 'Ver galeria')),
    results);
  const runs = store.get('studio.runs', []);
  if (!runs.length) results.append(h('div.empty', { style: { gridColumn: '1/-1' } }, h('div.big-e.sparkle', '🌷'), 'Suas imagens aparecem aqui.', h('br'), h('small', 'Tudo é salvo automaticamente na Galeria.')));

  function render() {
    const o = (g) => opts(g);
    const m = s.model;
    const setM = (k) => (v) => { m[k] = v; s.modelId && (s.modelId = s.modelId); changed(); };

    // 1. Pedido
    const promptSel = prompts.length ? select(prompts.map((p) => ({ id: p.id, label: (p.favorite ? '♥ ' : '') + p.name })), null, (id) => { const p = prompts.find((x) => x.id === id); if (p) { s.userPrompt = p.data.text; changed(true); } }, { empty: '✿ prompts salvos…' }) : null;
    const pedido = fold('O que você quer criar?', '💭', true,
      h('textarea', { placeholder: 'Ex.: modelo sentada na beira da cama, luz suave da manhã, mostrando o caimento do conjunto…', value: s.userPrompt, oninput: (e) => { s.userPrompt = e.target.value; changed(); } }),
      h('div.row', { style: { marginTop: '8px' } }, promptSel,
        h('button.btn.sm.ghost', { onclick: async () => { if (!s.userPrompt.trim()) return toast('Escreva algo primeiro'); const name = prompt('Nome para este prompt:', s.userPrompt.slice(0, 40)); if (!name) return; const { item } = await POST('/api/items', { type: 'prompt', name, data: { text: s.userPrompt }, favorite: true }); prompts.unshift(item); toast('Prompt salvo ♥'); render(); } }, '♡ Salvar prompt')),
      h('div.section-label', 'Formato'),
      chips(MAIN_ASPECTS.map((a) => ({ id: a, label: a, icon: ratioIcon(a) })).concat(Object.keys(meta.aspects).filter((a) => !MAIN_ASPECTS.includes(a)).map((a) => ({ id: a, label: a, icon: ratioIcon(a) }))), s.aspect, (v) => { s.aspect = v; changed(); }));

    // 2. Referências
    const refs = fold('Referências', '📎', true,
      h('small', { style: { display: 'block', marginBottom: '8px' } }, 'Envie quantas fotos quiser em cada campo. A foto da roupa é a mais importante para a fidelidade. Dica: clique num campo e cole (Ctrl+V), ou arraste uma imagem gerada.'),
      refSlots(s.refs, () => changed()));

    // 3. Modelo
    const modelCards = h('div.model-cards',
      h('div.model-card' + (!s.modelId ? '.on' : ''), { onclick: () => { s.modelId = null; changed(true); } }, h('div.av', '✏️'), 'Personalizar'),
      models.map((it) => h('div.model-card' + (s.modelId === it.id ? '.on' : ''), { onclick: () => { s.modelId = it.id; s.model = { ...s.model, ...(it.data.attrs || {}) }; changed(true); } },
        h('div.av', { style: it.data.refs?.[0] ? { backgroundImage: `url(${imgThumb(it.data.refs[0])})` } : {} }, it.data.refs?.[0] ? '' : '💁‍♀️'), (it.favorite ? '♥ ' : '') + it.name)));
    const attr = (g, k, label) => field(label, select(o(g), m[k], setM(k)));
    const modelo = fold('Modelo', '💁‍♀️', false, modelCards,
      h('div.grid2', attr('bodyType', 'bodyType', 'Tipo de corpo'), attr('height', 'height', 'Altura'), attr('skinTone', 'skinTone', 'Tom de pele'), attr('age', 'age', 'Idade (sempre adulta)'),
        attr('hairColor', 'hairColor', 'Cor do cabelo'), attr('hairLength', 'hairLength', 'Comprimento'), attr('hairStyle', 'hairStyle', 'Estilo do cabelo'), attr('makeup', 'makeup', 'Maquiagem')),
      h('div.section-label', 'Proporções'), chips(o('proportions'), m.proportions || [], (v) => { m.proportions = v; changed(); }, { multi: true }),
      field('Detalhes extras da modelo', h('input', { value: m.extra || '', placeholder: 'ex.: sardas suaves, unhas nude curtas', oninput: (e) => { m.extra = e.target.value; changed(); } })),
      h('div.row', { style: { marginTop: '10px' } }, h('button.btn.sm', { onclick: saveModel }, '♡ Salvar como modelo favorita')));

    // 4. Pose
    const pose = fold('Pose, enquadramento e look', '📐', true,
      h('div.section-label', 'Enquadramento'), chips(o('framing'), m.framing, setM('framing')),
      h('div.section-label', 'Vista'), chips(o('view'), m.view, setM('view')),
      h('div.grid2', { style: { marginTop: '10px' } }, attr('pose', 'pose', 'Pose'), attr('footwear', 'footwear', 'Calçados')),
      h('div.section-label', 'Acessórios'), chips(o('accessories'), m.accessories || [], (v) => { m.accessories = v; changed(); }, { multi: true }));

    // 5. Ambiente
    const env = s.environment || (envItem ? { name: envItem.name, description: envItem.data.description, custom: envItem.data.custom || {} } : null);
    const custom = s.environment?.custom || { ...(envItem?.data?.custom || {}) };
    const envCard = env ? h('div.lib-card', { style: { flexDirection: 'row', alignItems: 'stretch' } },
      h('div.cover', { style: { width: '110px', aspectRatio: 'auto', ...(envItem ? coverStyle(envItem) : { background: 'linear-gradient(135deg,#FCE1EC,#EEE6FB)' }) } }, envItem?.data?.refs?.length ? '' : envEmoji(envItem?.category)),
      h('div.body', h('b', env.name || 'Ambiente'), h('small', env.description), h('div.acts', h('button.btn.sm.ghost', { onclick: () => { s.environmentId = null; s.environment = null; envItem = null; changed(true); } }, 'remover'))))
      : h('div.info-box', 'Nenhum ambiente escolhido — a IA usa o pedido escrito ou a foto de referência do ambiente.');
    const ambiente = fold('Ambiente', '🛋️', true, envCard,
      h('div.row', { style: { marginTop: '10px' } },
        h('button.btn.sm', { onclick: async () => { const r = await pickEnvironments(); if (r?.[0]) { envItem = r[0]; s.environmentId = r[0].id; s.environment = null; changed(true); } } }, '🌸 Biblioteca'),
        h('button.btn.sm', { onclick: async () => { const { environments } = await POST('/api/environments/random', { count: 1 }); s.environment = environments[0]; s.environmentId = null; envItem = null; changed(true); toast('Ambiente inédito criado ✨'); } }, '✨ Inédito'),
        env ? h('button.btn.sm.ghost', { onclick: saveEnv }, '♡ Salvar ambiente') : null),
      env ? h('details', { style: { marginTop: '10px' } }, h('summary', { style: { cursor: 'pointer', fontWeight: 700, fontSize: '.85rem' } }, 'Personalizar móveis, cortinas, piso, luz e cores'),
        h('div.grid2', { style: { marginTop: '8px' } }, Object.entries(meta.envCustomFields).map(([k, label]) => field(label, h('input', { value: custom[k] || '', oninput: (e) => { custom[k] = e.target.value; s.environment = { ...(env || {}), custom }; changed(); } }))))) : null);

    // 6. Produto
    const produto = fold('Produto', '🎁', false,
      h('div.grid2', field('Nome da peça', h('input', { value: s.product.name, placeholder: 'Conjunto Lia', oninput: (e) => { s.product.name = e.target.value; changed(); } })),
        field('Cor', h('div.row', { style: { flexWrap: 'nowrap' } }, h('input', { value: s.product.color.name, placeholder: 'rosa bebê', oninput: (e) => { s.product.color.name = e.target.value; changed(); } }),
          h('input', { type: 'color', value: s.product.color.hex || '#f6bfd3', oninput: (e) => { s.product.color.hex = e.target.value; changed(); } })))),
      h('div.row', { style: { marginTop: '8px' } }, h('button.btn.sm', { onclick: async () => {
        const first = s.refs.roupa?.[0];
        if (!first) return toast('Envie a foto da peça em Referências primeiro', 'err');
        const colors = await detectColors(first);
        colorBox.replaceChildren(colorChips(colors, (c) => { s.product.color = { name: c.name.toLowerCase(), hex: c.hex }; changed(true); }));
      } }, '🎨 Detectar cor da foto'), colorBox),
      h('label.switch', { style: { marginTop: '8px' } }, h('input', { type: 'checkbox', checked: !!s.product.recolor, onchange: (e) => { s.product.recolor = e.target.checked; changed(); } }), 'Recolorir a peça da foto para esta cor'),
      field('Observações da peça', h('input', { value: s.product.notes || '', placeholder: 'ex.: tecido canelado, cós alto com elástico', oninput: (e) => { s.product.notes = e.target.value; changed(); } })));

    // 7. Estilo e IA
    const ia = fold('Estilo fotográfico e IA', '🎞️', false,
      field('Estilo fotográfico', select(meta.photoStyles, s.photoStyle, (v) => { s.photoStyle = v || 'light_airy'; changed(); }, { empty: null })),
      h('div', { style: { marginTop: '10px' } }, aiControls(s, changed)),
      h('div.grid3', { style: { marginTop: '10px' } },
        field('Variações', select([1, 2, 3, 4, 6, 8].map((n) => ({ id: String(n), label: String(n) })), String(s.variations), (v) => { s.variations = Number(v); changed(); }, { empty: null })),
        field('Semente (seed)', h('input', { type: 'number', value: s.seed ?? '', placeholder: 'aleatória', oninput: (e) => { s.seed = e.target.value === '' ? null : parseInt(e.target.value, 10); changed(); } })),
        field('Salvar na pasta', select(folders.map((f) => ({ id: f.id, label: f.name })), s.folder_id, (v) => { s.folder_id = v; changed(); }, { empty: 'Sem pasta' }))),
      h('div.section-label', 'Travar características'), locksControl(s.locks, changed));

    const actions = h('div.card.actions-bar',
      warnEl,
      h('div.row', { style: { marginTop: '6px' } }, costEl, h('span.spacer'),
        h('button.btn.sm.ghost', { onclick: showPrompt }, '👁 Ver prompt'),
        h('button.btn.sm.ghost', { onclick: () => { if (confirm('Limpar todas as escolhas do Estúdio?')) { s = defaultStudio(meta, settings); envItem = null; changed(true); } } }, 'Limpar')),
      h('button.btn.primary.big', { style: { marginTop: '10px' }, onclick: generate }, '✿ Gerar imagem', s.variations > 1 ? `ns (${s.variations})` : ''));

    form.replaceChildren(pedido, refs, modelo, pose, ambiente, produto, ia, actions);
  }

  async function saveModel() {
    const name = prompt('Nome da modelo favorita:', 'Minha modelo');
    if (!name) return;
    const { item } = await POST('/api/items', { type: 'modelo', name, data: { attrs: s.model, refs: s.refs.modelo || [] }, favorite: true });
    models.unshift(item); s.modelId = item.id; toast('Modelo salva ♥'); changed(true);
  }
  async function saveEnv() {
    const base = s.environment || { name: envItem?.name, description: envItem?.data?.description, custom: envItem?.data?.custom };
    const name = prompt('Nome do ambiente:', base.name || 'Meu ambiente');
    if (!name) return;
    const { item } = await POST('/api/items', { type: 'ambiente', name, category: base.category || envItem?.category || 'quarto', data: { description: base.description, custom: base.custom || {}, refs: s.refs.ambiente || [] }, favorite: true });
    envItem = item; s.environmentId = item.id; s.environment = null; toast('Ambiente salvo na biblioteca ♥'); changed(true);
  }
  async function showPrompt() {
    const pv = await POST('/api/preview', { params: toParams(s) });
    const ta = h('textarea', { value: s.promptOverride || pv.prompt, style: { minHeight: '320px', fontSize: '.82rem' } });
    const mm = modal('Prompt final', h('div', h('small', 'Este é o texto enviado à IA (em inglês, que dá resultados melhores). Você pode ajustar antes de gerar.'), ta,
      h('div.row', { style: { marginTop: '12px', justifyContent: 'flex-end' } },
        h('button.btn.ghost', { onclick: () => { s.promptOverride = null; save(); mm.close(); toast('Prompt automático restaurado'); } }, 'Restaurar automático'),
        h('button.btn.primary', { onclick: () => { s.promptOverride = ta.value; save(); mm.close(); toast('Prompt personalizado será usado na próxima geração'); } }, 'Usar este prompt'))));
  }
  async function generate() {
    try {
      const { batch } = await POST('/api/generate', { params: toParams(s), variations: s.variations, name: s.product?.name || s.userPrompt.slice(0, 40) || 'Geração avulsa' });
      runs.unshift(batch.id); store.set('studio.runs', runs.slice(0, 12));
      addRun(batch.id, true);
      toast('Na fila! Criando com carinho ✿');
      if (innerWidth < 1100) resultsCard.scrollIntoView({ behavior: 'smooth' });
    } catch (e) { toast(e.message, 'err'); }
  }
  function addRun(id, first) {
    results.querySelector('.empty')?.remove();
    const box = h('div', { style: { display: 'contents' } });
    if (first) results.prepend(box); else results.append(box);
    watchBatch(id, box);
  }

  render();
  refreshPreview();
  for (const id of runs.slice(0, 6)) addRun(id, false);
  const bar = await campaignBar('studio', () => ({ studio: pick(s, STUDIO_KEYS) }), () => renderStudio(root));
  root.replaceChildren(
    h('div.page-head', h('div', h('h1', 'Estúdio ', h('span.sparkle', '✨')), h('p', 'Fotos claras, naturais e delicadas — com fidelidade total à sua peça.'))),
    bar,
    h('div.studio', form, resultsCard));
}
