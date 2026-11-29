// CENTRAL DE PRODUÇÃO: cores × modelos × ambientes × ângulos × poses → fila automática.
import { h, toast, field, chips, select, card, ratioIcon, fmtDate, store, modal } from '../ui.js';
import { GET, POST, PUT, fileUrl, imgThumb } from '../api.js';
import { getMeta, opts } from '../state.js';
import { refSlots } from '../components/refs.js';
import { pickEnvironments, coverStyle, envEmoji } from '../components/pickers.js';
import { watchBatch } from '../components/jobs.js';
import { aiControls } from './studio.js';
import { openVideoModal, detectColors, colorChips } from '../components/extras.js';
import { campaignBar } from '../components/campaigns.js';

export function productEditor(product, onSaved) {
  const p = product ? structuredClone(product) : { name: '', data: { notes: '', refs: {}, colors: [{ name: 'Original', hex: '', original: true, refs: {} }] } };
  const d = p.data;
  d.refs ||= {}; d.colors ||= [];
  const colorsBox = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } });
  const detected = h('div', { style: { marginBottom: '8px' } });
  const renderColors = () => colorsBox.replaceChildren(...d.colors.map((c, i) => h('div.card', { style: { padding: '12px' } },
    h('div.row', { style: { flexWrap: 'nowrap' } },
      h('input', { value: c.name, placeholder: 'Nome da cor', oninput: (e) => { c.name = e.target.value; } }),
      h('input', { type: 'color', value: c.hex || '#f6bfd3', oninput: (e) => { c.hex = e.target.value; } }),
      h('button.btn.icon.ghost', { title: 'Remover cor', onclick: () => { d.colors.splice(i, 1); renderColors(); } }, '✕')),
    h('label.switch', { style: { margin: '6px 0' } }, h('input', { type: 'checkbox', checked: !!c.original, onchange: (e) => { c.original = e.target.checked; } }), 'é a cor da foto original'),
    h('small', 'Foto desta cor (opcional — sem foto, a IA recolore a partir da original):'),
    refSlots((c.refs ||= {}), () => {}, ['roupa', 'roupa_costas']))));
  renderColors();
  const body = h('div',
    h('div.grid2', field('Nome do produto', h('input', { value: p.name, placeholder: 'Conjunto Lia', oninput: (e) => { p.name = e.target.value; } })),
      field('Observações (detalhes reais da peça)', h('input', { value: d.notes || '', placeholder: 'tecido canelado, sem bolsos', oninput: (e) => { d.notes = e.target.value; } }))),
    h('div.section-label', 'Fotos da peça'), refSlots(d.refs, () => {}, ['roupa', 'roupa_costas', 'roupa_lateral', 'roupa_detalhe']),
    h('div.section-label', 'Cores'),
    h('div.row', { style: { marginBottom: '8px' } }, h('button.btn.sm', { onclick: async (ev) => {
      const first = d.refs.roupa?.[0];
      if (!first) return toast('Envie primeiro a foto da peça (frente)', 'err');
      ev.target.disabled = true;
      try {
        const colors = await detectColors(first);
        detected.replaceChildren(h('small', 'Toque numa cor para adicionar:'), colorChips(colors, (c) => {
          const orig = d.colors.find((x) => x.original);
          if (orig && !orig.hex) { orig.hex = c.hex; if (!orig.name || orig.name === 'Original') orig.name = c.name; } else d.colors.push({ name: c.name, hex: c.hex, refs: {} });
          renderColors(); toast(`${c.name} adicionada ✓`);
        }));
      } catch (e) { toast(e.message, 'err'); } finally { ev.target.disabled = false; }
    } }, '🎨 Detectar cores da foto')),
    detected, colorsBox,
    h('button.btn.sm', { style: { marginTop: '8px' }, onclick: () => { d.colors.push({ name: '', hex: '', refs: {} }); renderColors(); } }, '+ adicionar cor'),
    h('div.row', { style: { justifyContent: 'flex-end', marginTop: '14px' } }, h('button.btn.primary', {
      onclick: async () => {
        if (!p.name.trim()) return toast('Dê um nome ao produto', 'err');
        const { item } = p.id ? await PUT(`/api/items/${p.id}`, { name: p.name, data: d }) : await POST('/api/items', { type: 'produto', name: p.name, data: d });
        m.close(); toast('Produto salvo ♥'); onSaved?.(item);
      },
    }, 'Salvar produto')));
  const m = modal(p.id ? 'Editar produto' : 'Novo produto', body, { wide: true });
}

export async function renderBatch(root) {
  const meta = await getMeta();
  const { settings } = await GET('/api/settings');
  const [{ items: products }, { items: models }, { folders }] = await Promise.all([GET('/api/items?type=produto'), GET('/api/items?type=modelo'), GET('/api/folders')]);
  const st = store.get('batch', null) || {
    productId: null, colors: [], modelIds: [], envs: [], views: ['frente'], poses: [], variations: 1,
    base: { provider: settings.defaultProvider, model_id: settings.defaultModel[settings.defaultProvider], aspect: '9:16', quality: 'alta', resolution: '2K', photoStyle: 'light_airy', userPrompt: '', model: { framing: 'corpo_inteiro', makeup: 'imperceptivel', age: '20s' }, locks: { roupa: true } },
    newFolder: true,
  };
  const save = () => store.set('batch', st);
  const form = h('div');
  const planBox = h('div');
  const list = h('div');

  const product = () => products.find((p) => p.id === st.productId);
  function render() {
    const prod = product();
    const prodCard = card('1. Produto', '🎁',
      h('div.row', select(products.map((p) => ({ id: p.id, label: p.name })), st.productId, (v) => { st.productId = v; st.colors = []; save(); render(); }, { empty: 'escolha um produto…' }),
        h('button.btn.sm', { onclick: () => productEditor(null, (it) => { products.unshift(it); st.productId = it.id; save(); render(); }) }, '+ novo'),
        prod ? h('button.btn.sm.ghost', { onclick: () => productEditor(prod, (it) => { Object.assign(prod, it); render(); }) }, 'editar') : null),
      prod ? h('div', { style: { marginTop: '10px' } },
        h('div.row', Object.values(prod.data.refs || {}).flat().slice(0, 6).map((id) => h('img', { src: imgThumb(id), style: { width: '48px', height: '60px', objectFit: 'cover', borderRadius: '10px' } }))),
        !(prod.data.refs?.roupa?.length) ? h('div.warn-box', { style: { marginTop: '8px' } }, '⚠️ Este produto não tem foto da roupa — a fidelidade fica comprometida.') : null,
        h('div.section-label', 'Cores (nenhuma marcada = todas)'),
        chips((prod.data.colors || []).map((c, i) => ({ id: i, label: c.name || `cor ${i + 1}`, icon: h('span', { style: { width: '12px', height: '12px', borderRadius: '50%', background: c.hex || '#eee', display: 'inline-block' } }) })), st.colors, (v) => { st.colors = v; save(); }, { multi: true }))
        : h('small', 'Cadastre a peça com fotos (frente, costas…) e as cores que vai vender.'));

    const modelsCard = card('2. Modelos', '💁‍♀️', h('small', 'Selecione uma ou várias (nenhuma = conforme ajustes abaixo).'),
      h('div.model-cards', { style: { marginTop: '8px' } }, models.map((it) => h('div.model-card' + (st.modelIds.includes(it.id) ? '.on' : ''), {
        onclick: () => { st.modelIds = st.modelIds.includes(it.id) ? st.modelIds.filter((x) => x !== it.id) : [...st.modelIds, it.id]; save(); render(); },
      }, h('div.av', { style: it.data.refs?.[0] ? { backgroundImage: `url(${imgThumb(it.data.refs[0])})` } : {} }, it.data.refs?.[0] ? '' : '💁‍♀️'), it.name))));

    const envCard = card('3. Ambientes', '🛋️',
      h('div.row', st.envs.map((e, i) => h('div.chip.on', envEmoji(e.category), e.name, h('span', { style: { cursor: 'pointer' }, onclick: () => { st.envs.splice(i, 1); save(); render(); } }, ' ✕'))),
        h('button.btn.sm', { onclick: async () => { const r = await pickEnvironments({ multi: true, selected: st.envs.map((e) => e.id) }); if (r) { st.envs = r.map((e) => ({ id: e.id, name: e.name, category: e.category })); save(); render(); } } }, '🌸 Escolher ambientes')));

    const angleCard = card('4. Ângulos e poses', '🔄',
      h('div.section-label', 'Vistas'), chips(opts('view'), st.views, (v) => { st.views = v; save(); }, { multi: true }),
      h('div.section-label', 'Poses (nenhuma = natural)'), chips(opts('pose'), st.poses, (v) => { st.poses = v; save(); }, { multi: true }),
      h('div.section-label', 'Enquadramento'), chips(opts('framing'), st.base.model.framing, (v) => { st.base.model.framing = v; save(); }),
      h('div.grid2', { style: { marginTop: '10px' } },
        field('Calçados', select(opts('footwear'), st.base.model.footwear, (v) => { st.base.model.footwear = v; save(); })),
        field('Variações por combinação', select([1, 2, 3, 4].map((n) => ({ id: String(n), label: String(n) })), String(st.variations), (v) => { st.variations = Number(v); save(); }, { empty: null }))));

    const aiBox = h('div');
    const renderAi = () => { save(); aiBox.replaceChildren(aiControls(st.base, renderAi)); };
    renderAi();
    const styleCard = card('5. Estilo e IA', '🎞️',
      h('div.section-label', 'Formato'), chips(['9:16', '4:5', '1:1', '16:9'].map((a) => ({ id: a, label: a, icon: ratioIcon(a) })), st.base.aspect, (v) => { st.base.aspect = v; save(); }),
      h('div', { style: { marginTop: '10px' } }, field('Estilo fotográfico', select(meta.photoStyles, st.base.photoStyle, (v) => { st.base.photoStyle = v || 'light_airy'; save(); }, { empty: null }))),
      h('div', { style: { marginTop: '10px' } }, aiBox),
      field('Pedido extra para todas as fotos (opcional)', h('input', { value: st.base.userPrompt, placeholder: 'ex.: modelo sorrindo levemente', oninput: (e) => { st.base.userPrompt = e.target.value; save(); } })),
      h('label.switch', { style: { marginTop: '10px' } }, h('input', { type: 'checkbox', checked: st.newFolder, onchange: (e) => { st.newFolder = e.target.checked; save(); } }), 'Criar uma pasta nova para este lote'),
      !st.newFolder ? field('Pasta', select(folders.map((f) => ({ id: f.id, label: f.name })), st.folderId, (v) => { st.folderId = v; save(); }, { empty: 'Sem pasta' })) : null);

    form.replaceChildren(prodCard, modelsCard, envCard, angleCard, styleCard,
      h('div.card', h('div.row', h('button.btn', { onclick: doPlan }, '🧮 Calcular combinações'), h('button.btn.primary', { onclick: start }, '🎀 Iniciar produção')), planBox));
  }

  function buildPlan() {
    const prod = product();
    return {
      base: st.base, project_id: prod?.id,
      product: prod ? { name: prod.name, notes: prod.data.notes, refs: prod.data.refs, colors: prod.data.colors } : undefined,
      colors: st.colors, modelIds: st.modelIds, environmentIds: st.envs.map((e) => e.id), views: st.views, poses: st.poses, variations: st.variations,
    };
  }
  async function doPlan() {
    try {
      const r = await POST('/api/batches/plan', { plan: buildPlan() });
      const warns = [...new Set(r.combinations.flatMap((c) => c.warnings))];
      planBox.replaceChildren(h('div.info-box', { style: { marginTop: '12px' } },
        h('b', `${r.total} imagens`), ' serão geradas', r.estimatedCost ? ` · custo estimado ≈ US$ ${r.estimatedCost.usd} (R$ ${r.estimatedCost.brl})` : ''),
        warns.length ? h('div.warn-box', { style: { marginTop: '8px' } }, warns.map((w) => h('div', '⚠️ ', w))) : null);
      return r;
    } catch (e) { toast(e.message, 'err'); return null; }
  }
  async function start() {
    const r = await doPlan();
    if (!r) return;
    if (r.total > 20 && !confirm(`Gerar ${r.total} imagens${r.estimatedCost ? ` (≈ R$ ${r.estimatedCost.brl})` : ''}?`)) return;
    try {
      const plan = buildPlan();
      const name = `${product()?.name || 'Lote'} · ${new Date().toLocaleDateString('pt-BR')}`;
      if (st.newFolder) plan.folder_id = (await POST('/api/folders', { name, color: '#DCCFF4' })).folder.id;
      else plan.folder_id = st.folderId || null;
      await POST('/api/batches', { plan, name });
      toast('Produção iniciada! 🎀', 'ok');
      loadList();
    } catch (e) { toast(e.message, 'err'); }
  }

  async function loadList() {
    const { batches } = await GET('/api/batches?limit=30');
    list.replaceChildren(...(batches.length ? batches.map(batchCard) : [h('div.empty', h('div.big-e', '🎀'), 'Nenhuma produção ainda.')]));
    if (batches.some((b) => !b.done) && root.isConnected) setTimeout(() => root.isConnected && refreshCards(), 2500);
  }
  async function refreshCards() {
    const { batches } = await GET('/api/batches?limit=30');
    for (const b of batches) {
      const el = list.querySelector(`[data-b="${b.id}"]`);
      if (el && el.dataset.sig !== sigOf(b)) el.replaceWith(batchCard(b));
    }
    if (batches.some((b) => !b.done) && root.isConnected) setTimeout(refreshCards, 2500);
  }
  const sigOf = (b) => JSON.stringify(b.counts);
  function batchCard(b) {
    const c = b.counts;
    const jobsBox = h('div.jobs-grid.gallery', { style: { marginTop: '12px' } });
    let open = false;
    const el = h('div.card.batch-card', { 'data-b': b.id, 'data-sig': sigOf(b) },
      h('div.head', h('div', { style: { flex: 1, minWidth: '180px' } }, h('b', b.name), h('div', h('small', `${fmtDate(b.created_at)} · ${b.total} imagens${b.cost ? ` · ≈ US$ ${b.cost}` : ''}`))),
        h('div.counts', h('span.st-concluido', `✓ ${c.concluido}`), h('span.st-processando', `◌ ${c.processando}`), h('span.st-pendente', `… ${c.pendente}`), c.erro ? h('span.st-erro', `✕ ${c.erro}`) : null, c.cancelado ? h('span.st-cancelado', `⏸ ${c.cancelado}`) : null)),
      h('div.progress', { style: { margin: '10px 0' } }, h('i', { style: { width: `${Math.round(b.progress * 100)}%` } })),
      h('div.row',
        h('button.btn.sm', { onclick: () => { open = !open; jobsBox.classList.toggle('hidden', !open); if (open && !jobsBox.childElementCount) watchBatch(b.id, jobsBox, { compact: true }); } }, '👁 Ver imagens'),
        !b.done ? h('button.btn.sm.danger', { onclick: async () => { await POST(`/api/batches/${b.id}/cancel`); toast('Cancelando…'); loadList(); } }, 'Cancelar') : null,
        c.erro || c.cancelado ? h('button.btn.sm', { onclick: async () => { await POST(`/api/batches/${b.id}/retry`); toast('Tentando novamente as que falharam'); loadList(); } }, '↻ Repetir falhas') : null,
        h('span.spacer'),
        h('a.btn.sm', { href: fileUrl(`/api/batches/${b.id}/zip`) }, '⬇️ ZIP'),
        h('a.btn.sm.ok', { href: fileUrl(`/api/batches/${b.id}/zip?approved=1`) }, '⬇️ Só aprovadas'),
        h('a.btn.sm.ghost', { href: `#/galeria?batch=${b.id}` }, 'Revisar'),
        b.config?.kind !== 'video' ? h('button.btn.sm', { onclick: async () => {
          const { images } = await GET(`/api/images?batch=${b.id}&review=aprovada&limit=200`);
          if (!images.length) return toast('Aprove algumas imagens primeiro (Revisar → ✓ Aprovar)');
          openVideoModal(images.map((i) => i.id), { title: `Vídeos · ${b.name}` });
        } }, '🎬 Vídeos das aprovadas') : null),
      jobsBox);
    jobsBox.classList.add('hidden');
    return el;
  }

  render();
  loadList();
  const bar = await campaignBar('batch', () => ({ batch: { modelIds: st.modelIds, envs: st.envs, views: st.views, poses: st.poses, variations: st.variations, base: st.base } }), () => renderBatch(root));
  root.replaceChildren(
    bar,
    h('div.page-head', h('div', h('h1', 'Central de produção ', h('span.sparkle', '🎀')), h('p', 'Escolha cores, modelos, ambientes e ângulos — o Ateliê monta e gera todas as combinações.'))),
    h('div.studio', form, h('div.results', h('div.card', h('div.card-title', h('h3', h('span.dot', '📦'), 'Produções')), list))));
}
