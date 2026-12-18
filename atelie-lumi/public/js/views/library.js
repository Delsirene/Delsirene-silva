// BIBLIOTECA: ambientes, modelos, produtos e prompts favoritos.
import { h, toast, modal, field, select, chips, store } from '../ui.js';
import { GET, POST, PUT, DEL, uploadFiles } from '../api.js';
import { getMeta, opts } from '../state.js';
import { refSlots } from '../components/refs.js';
import { coverStyle, envEmoji } from '../components/pickers.js';
import { watchBatch } from '../components/jobs.js';
import { productEditor } from './batch.js';
import { applyCampaign } from '../components/campaigns.js';

const TABS = [['ambiente', '🛋️ Ambientes'], ['modelo', '💁‍♀️ Modelos'], ['produto', '🎁 Produtos'], ['campanha', '🎀 Campanhas'], ['prompt', '💭 Prompts']];

export async function renderLibrary(root, query = {}) {
  const meta = await getMeta();
  let tab = query.tab || store.get('lib.tab', 'ambiente');
  let cat = '';
  let q = '';
  let favOnly = false;
  let items = [];
  const grid = h('div.lib-grid');
  const tools = h('div');
  const tabsEl = h('div.tabs');

  async function load() {
    items = (await GET(`/api/items?type=${tab}`)).items;
    renderGrid();
  }
  const useInStudio = (patch) => { const s = store.get('studio', {}) || {}; store.set('studio', { ...s, ...patch }); location.hash = '#/criar'; toast('Aplicado no Estúdio ✿'); };

  function renderTabs() {
    tabsEl.replaceChildren(...TABS.map(([id, label]) => h('button.chip' + (tab === id ? '.on' : ''), { onclick: () => { tab = id; store.set('lib.tab', id); cat = ''; renderTabs(); renderTools(); load(); } }, label)));
  }
  function renderTools() {
    const search = h('input', { placeholder: 'Buscar…', style: { flex: '1 1 200px' }, oninput: (e) => { q = e.target.value.toLowerCase(); renderGrid(); } });
    const fav = h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { favOnly = e.target.checked; renderGrid(); } }), '♥ favoritos');
    const rows = [h('div.row', search, fav,
      tab === 'ambiente' ? [h('button.btn.primary.sm', { onclick: inedito }, '✨ Criar ambientes inéditos'), h('button.btn.sm', { onclick: uploadEnv }, '📷 Enviar ambiente de referência'), h('button.btn.sm.ghost', { onclick: () => editEnv() }, '+ Novo')] : null,
      tab === 'modelo' ? h('button.btn.primary.sm', { onclick: () => editModel() }, '+ Nova modelo') : null,
      tab === 'produto' ? h('button.btn.primary.sm', { onclick: () => productEditor(null, load) }, '+ Novo produto') : null,
      tab === 'prompt' ? h('button.btn.primary.sm', { onclick: () => editPrompt() }, '+ Novo prompt') : null,
      tab === 'campanha' ? h('small', 'Crie campanhas pelo botão "♡ Salvar como campanha" no Estúdio ou na Produção.') : null)];
    if (tab === 'ambiente') rows.push(h('div', { style: { marginTop: '10px' } }, chips([{ id: '', label: 'Todos' }, ...Object.entries(meta.envCategories).map(([id, l]) => ({ id, label: `${envEmoji(id)} ${l}` }))], cat, (v) => { cat = v; renderGrid(); })));
    tools.replaceChildren(...rows);
  }

  function renderGrid() {
    const list = items.filter((i) => (!cat || i.category === cat) && (!favOnly || i.favorite) && (!q || (i.name + JSON.stringify(i.data)).toLowerCase().includes(q)));
    grid.replaceChildren(...list.map((it, idx) => {
      const favBtn = h('button.fav', { title: 'Favoritar', onclick: async (e) => { e.stopPropagation(); it.favorite = !it.favorite; await PUT(`/api/items/${it.id}`, { favorite: it.favorite }); favBtn.textContent = it.favorite ? '♥' : '♡'; } }, it.favorite ? '♥' : '♡');
      const icon = tab === 'ambiente' ? envEmoji(it.category) : tab === 'modelo' ? '💁‍♀️' : tab === 'produto' ? '🎁' : tab === 'campanha' ? '🎀' : '💭';
      const firstRef = it.data?.refs?.[0] || it.data?.refs?.roupa?.[0];
      const cov = firstRef && typeof firstRef === 'string' ? coverStyle({ data: { refs: [firstRef] } }) : coverStyle({ data: {} }, idx);
      const desc = tab === 'ambiente' ? it.data.description : tab === 'modelo' ? Object.entries(it.data.attrs || {}).filter(([k]) => k !== 'accessories' && k !== 'proportions').map(([k, v]) => meta.options[k]?.find((o) => o.id === v)?.label).filter(Boolean).join(' · ')
        : tab === 'produto' ? `${(it.data.colors || []).map((c) => c.name).join(', ')}`
        : tab === 'campanha' ? [it.data.studio ? 'Estúdio' : '', it.data.batch ? `Produção (${it.data.batch.envs?.length || 0} ambientes, ${it.data.batch.modelIds?.length || 0} modelos)` : '', it.data.notes || ''].filter(Boolean).join(' · ')
        : it.data.text;
      const acts = {
        ambiente: [h('button.btn.sm.primary', { onclick: () => useInStudio({ environmentId: it.id, environment: null }) }, 'Usar'), h('button.btn.sm', { onclick: () => editEnv(it) }, 'Editar'), h('button.btn.sm.ghost', { onclick: () => previewEnv(it) }, '📸 Prévia')],
        modelo: [h('button.btn.sm.primary', { onclick: () => { const s = store.get('studio', {}) || {}; useInStudio({ modelId: it.id, model: { ...(s.model || {}), ...it.data.attrs } }); } }, 'Usar'), h('button.btn.sm', { onclick: () => editModel(it) }, 'Editar')],
        produto: [h('a.btn.sm.primary', { href: '#/lote' }, 'Produzir'), h('button.btn.sm', { onclick: () => productEditor(it, load) }, 'Editar')],
        prompt: [h('button.btn.sm.primary', { onclick: () => useInStudio({ userPrompt: it.data.text }) }, 'Usar'), h('button.btn.sm', { onclick: () => editPrompt(it) }, 'Editar')],
        campanha: [
          it.data.studio ? h('button.btn.sm.primary', { onclick: () => { applyCampaign(it, 'studio'); location.hash = '#/criar'; toast('Campanha aplicada no Estúdio ✿'); } }, 'Estúdio') : null,
          it.data.batch ? h('button.btn.sm.primary', { onclick: () => { applyCampaign(it, 'batch'); location.hash = '#/lote'; toast('Campanha aplicada na Produção 🎀'); } }, 'Produção') : null,
          h('button.btn.sm', { onclick: async () => { const name = prompt('Nome da campanha:', it.name); if (name === null) return; const notes = prompt('Anotações (opcional):', it.data.notes || ''); await PUT(`/api/items/${it.id}`, { name, data: { ...it.data, notes: notes || '' } }); load(); } }, 'Editar')],
      }[tab];
      return h('div.lib-card', h('div.cover', { style: cov }, firstRef ? '' : icon, favBtn),
        h('div.body', h('b', it.name), h('small', desc || ''),
          h('div.acts', acts,
            h('button.btn.sm.ghost', { title: 'Duplicar', onclick: async () => { await POST(`/api/items/${it.id}/duplicate`); toast('Duplicado'); load(); } }, '⧉'),
            h('button.btn.sm.ghost', { title: 'Excluir', onclick: async () => { if (confirm(`Excluir "${it.name}"?`)) { await DEL(`/api/items/${it.id}`); load(); } } }, '🗑'))));
    }));
    if (!list.length) grid.append(h('div.empty', { style: { gridColumn: '1/-1' } }, h('div.big-e', '🌸'), 'Nada aqui ainda.'));
  }

  // ---- Ambientes ----
  function editEnv(it) {
    const e = it ? structuredClone(it) : { name: '', category: 'quarto', data: { description: '', custom: {}, refs: [] } };
    e.data.custom ||= {}; e.data.refs ||= [];
    const refHolder = { ambiente: e.data.refs };
    const body = h('div',
      h('div.grid2', field('Nome', h('input', { value: e.name, oninput: (ev) => { e.name = ev.target.value; } })),
        field('Categoria', select(Object.entries(meta.envCategories).map(([id, label]) => ({ id, label })), e.category, (v) => { e.category = v; }, { empty: null }))),
      field('Descrição do ambiente (em inglês funciona melhor, mas português também serve)', h('textarea', { value: e.data.description, oninput: (ev) => { e.data.description = ev.target.value; } })),
      h('div.section-label', 'Personalização'),
      h('div.grid2', Object.entries(meta.envCustomFields).map(([k, label]) => field(label, h('input', { value: e.data.custom[k] || '', oninput: (ev) => { e.data.custom[k] = ev.target.value; } })))),
      h('div.section-label', 'Fotos de referência do ambiente'), refSlots(refHolder, () => { e.data.refs = refHolder.ambiente; }, ['ambiente']),
      h('div.row', { style: { justifyContent: 'flex-end', marginTop: '14px' } }, h('button.btn.primary', {
        onclick: async () => {
          e.data.refs = refHolder.ambiente || [];
          if (e.id) await PUT(`/api/items/${e.id}`, { name: e.name, category: e.category, data: e.data });
          else await POST('/api/items', { type: 'ambiente', name: e.name || 'Meu ambiente', category: e.category, data: e.data });
          m.close(); toast('Ambiente salvo ♥'); load();
        },
      }, 'Salvar')));
    const m = modal(e.id ? 'Editar ambiente' : 'Novo ambiente', body, { wide: true });
  }
  async function inedito() {
    const box = h('div.lib-grid');
    let category = '';
    const gen = async () => {
      const { environments } = await POST('/api/environments/random', { count: 6, category: category || undefined });
      box.replaceChildren(...environments.map((e, i) => h('div.lib-card', h('div.cover', { style: coverStyle({ data: {} }, i) }, envEmoji(e.category)),
        h('div.body', h('b', e.name), h('small', `${e.description} · ${e.custom.palette}, ${e.custom.furniture}, ${e.custom.curtains}`),
          h('div.acts', h('button.btn.sm.primary', { onclick: async (ev) => { await POST('/api/items', { type: 'ambiente', name: e.name, category: e.category, data: { description: e.description, custom: e.custom, refs: [] }, favorite: true }); ev.target.textContent = 'Salvo ♥'; ev.target.disabled = true; load(); } }, '♡ Salvar'),
            h('button.btn.sm', { onclick: () => { m.close(); useInStudio({ environment: e, environmentId: null }); } }, 'Usar agora'))))));
    };
    const body = h('div', h('div.row', { style: { marginBottom: '12px' } },
      select(Object.entries(meta.envCategories).map(([id, label]) => ({ id, label })), '', (v) => { category = v || ''; }, { empty: 'Qualquer categoria' }),
      h('button.btn.primary', { onclick: gen }, '✨ Gerar novas ideias')), box);
    const m = modal('Ambientes inéditos', body, { wide: true });
    gen();
  }
  function uploadEnv() {
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async (ev) => {
      const assets = await uploadFiles(ev.target.files, 'ambiente');
      const name = prompt('Nome do ambiente:', 'Meu ambiente de referência') || 'Ambiente de referência';
      await POST('/api/items', { type: 'ambiente', name, category: 'quarto', data: { description: 'recreate the room shown in the environment reference photo', custom: {}, refs: assets.map((a) => a.id) }, favorite: true });
      toast('Ambiente de referência salvo ♥'); load();
    } });
    input.click();
  }
  async function previewEnv(it) {
    const { settings } = await GET('/api/settings');
    const box = h('div.gallery');
    modal(`Prévia · ${it.name}`, h('div', h('small', 'Gera uma foto do ambiente vazio (sem modelo). Se gostar, use como referência do ambiente.'), h('div', { style: { height: '10px' } }), box));
    const { batch } = await POST('/api/generate', { params: { provider: settings.defaultProvider, environmentId: it.id, aspect: '4:5', userPrompt: 'An empty interior photo of this setting with no people, wide angle, styled for a fashion shoot.' }, name: `Prévia ambiente · ${it.name}` });
    watchBatch(batch.id, box, { onDone: async (b) => {
      const imgId = b.jobs[0]?.image_id;
      if (!imgId) return;
      box.after(h('button.btn.primary', { style: { marginTop: '10px' }, onclick: async (ev) => { await PUT(`/api/items/${it.id}`, { data: { ...it.data, refs: [...(it.data.refs || []), imgId] } }); ev.target.textContent = 'Definida ✓'; load(); } }, '♥ Usar como foto de referência deste ambiente'));
    } });
  }

  // ---- Modelos ----
  function editModel(it) {
    const md = it ? structuredClone(it) : { name: '', data: { attrs: { age: '20s', makeup: 'imperceptivel' }, refs: [] } };
    const a = md.data.attrs ||= {};
    const refHolder = { modelo: md.data.refs || [] };
    const sel = (g, label) => field(label, select(opts(g), a[g], (v) => { a[g] = v; }));
    const body = h('div',
      field('Nome', h('input', { value: md.name, placeholder: 'ex.: Ana · clara, cabelo castanho', oninput: (e) => { md.name = e.target.value; } })),
      h('div.grid2', { style: { marginTop: '10px' } }, sel('bodyType', 'Tipo de corpo'), sel('height', 'Altura'), sel('skinTone', 'Tom de pele'), sel('age', 'Idade'), sel('hairColor', 'Cor do cabelo'), sel('hairLength', 'Comprimento'), sel('hairStyle', 'Estilo do cabelo'), sel('makeup', 'Maquiagem')),
      h('div.section-label', 'Proporções'), chips(opts('proportions'), a.proportions || [], (v) => { a.proportions = v; }, { multi: true }),
      field('Detalhes extras', h('input', { value: a.extra || '', oninput: (e) => { a.extra = e.target.value; } })),
      h('div.section-label', 'Fotos de referência da modelo (mantém o mesmo rosto/corpo)'), refSlots(refHolder, () => {}, ['modelo']),
      h('div.row', { style: { justifyContent: 'flex-end', marginTop: '14px' } }, h('button.btn.primary', {
        onclick: async () => {
          md.data.refs = refHolder.modelo || [];
          if (md.id) await PUT(`/api/items/${md.id}`, { name: md.name, data: md.data });
          else await POST('/api/items', { type: 'modelo', name: md.name || 'Minha modelo', data: md.data, favorite: true });
          m.close(); toast('Modelo salva ♥'); load();
        },
      }, 'Salvar')));
    const m = modal(md.id ? 'Editar modelo' : 'Nova modelo', body, { wide: true });
  }

  // ---- Prompts ----
  function editPrompt(it) {
    const p = it ? structuredClone(it) : { name: '', data: { text: '' } };
    const body = h('div', field('Nome', h('input', { value: p.name, oninput: (e) => { p.name = e.target.value; } })),
      field('Texto', h('textarea', { value: p.data.text, style: { minHeight: '160px' }, oninput: (e) => { p.data.text = e.target.value; } })),
      h('div.row', { style: { justifyContent: 'flex-end', marginTop: '14px' } }, h('button.btn.primary', {
        onclick: async () => {
          if (p.id) await PUT(`/api/items/${p.id}`, { name: p.name, data: p.data });
          else await POST('/api/items', { type: 'prompt', name: p.name || 'Prompt', data: p.data, favorite: true });
          m.close(); load();
        },
      }, 'Salvar')));
    const m = modal(p.id ? 'Editar prompt' : 'Novo prompt', body);
  }

  renderTabs(); renderTools(); load();
  root.replaceChildren(
    h('div.page-head', h('div', h('h1', 'Biblioteca ', h('span.sparkle', '🌸')), h('p', 'Ambientes, modelos, produtos e prompts prontos — sem escrever prompts enormes toda vez.'))),
    tabsEl, h('div.card', { style: { marginBottom: '14px' } }, tools), grid);
}
