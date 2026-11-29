// EDIÇÃO: provador virtual, troca de cor/modelo/ambiente/acessórios/pose, vistas, catálogo,
// remoção/substituição de objetos, edição localizada com pincel, ampliação, anatomia, embalagem, vídeo.
import { h, toast, field, chips, select, card, store } from '../ui.js';
import { GET, POST, imgFull, imgThumb, uploadFiles } from '../api.js';
import { getMeta, opts } from '../state.js';
import { refSlots } from '../components/refs.js';
import { pickEnvironments } from '../components/pickers.js';
import { watchBatch } from '../components/jobs.js';
import { aiControls, locksControl } from './studio.js';

const TOOLS = [
  ['provador', '👗', 'Provador virtual'], ['cor', '🎨', 'Trocar cor'], ['modelo', '💁‍♀️', 'Trocar modelo'], ['ambiente', '🛋️', 'Trocar ambiente'],
  ['acessorios', '👜', 'Acessórios'], ['pose', '🤸‍♀️', 'Alterar pose'], ['angulo', '🔄', 'Frente/costas/lateral'], ['catalogo', '🧺', 'Catálogo sem modelo'],
  ['remover', '🧽', 'Remover objeto'], ['substituir', '🔁', 'Substituir objeto'], ['local', '🖌️', 'Editar área'], ['ampliar', '🔍', 'Ampliar resolução'],
  ['fundo', '✂️', 'Tirar fundo'], ['anatomia', '🩹', 'Corrigir anatomia'], ['embalado', '🎁', 'Produto embalado'], ['video', '🎬', 'Preparar p/ vídeo'], ['livre', '✍️', 'Edição livre'],
];
const MASK_TOOLS = ['remover', 'substituir', 'local'];

export async function renderEdit(root, id) {
  await getMeta();
  if (typeof id !== 'string' || !id) return renderPickSource(root);
  const { settings } = await GET('/api/settings');
  const src = id.startsWith('i_') ? (await GET(`/api/images/${id}`)).image : null;
  const s = store.get('edit', null) || {};
  Object.assign(s, {
    sourceImageId: id, tool: s.tool || 'provador', toolOptions: {}, refs: {}, locks: { modelo: true, roupa: true, ambiente: true, iluminacao: true },
    provider: s.provider || settings.defaultProvider, model_id: s.model_id || settings.defaultModel[s.provider || settings.defaultProvider],
    quality: s.quality || 'alta', resolution: s.resolution || '2K', userPrompt: '', variations: 1,
  });
  if (src?.params?.refs) for (const k of ['roupa', 'roupa_costas', 'roupa_lateral', 'roupa_detalhe']) if (src.params.refs[k]) s.refs[k] = [...src.params.refs[k]];

  // ---- pincel de seleção ----
  const img = h('img', { src: imgFull(id), crossOrigin: 'anonymous' });
  const overlay = h('canvas');
  const maskC = document.createElement('canvas');
  let brush = 40, erasing = false, drawing = false, hasMask = false;
  const wrap = h('div.canvas-wrap', img, overlay);
  img.onload = () => {
    for (const c of [overlay, maskC]) { c.width = img.naturalWidth; c.height = img.naturalHeight; }
    const mctx = maskC.getContext('2d'); mctx.fillStyle = '#000'; mctx.fillRect(0, 0, maskC.width, maskC.height);
    fit();
  };
  const fit = () => { overlay.style.width = img.clientWidth + 'px'; overlay.style.height = img.clientHeight + 'px'; };
  addEventListener('resize', fit);
  const pos = (e) => { const r = overlay.getBoundingClientRect(); return [(e.clientX - r.left) * (overlay.width / r.width), (e.clientY - r.top) * (overlay.height / r.height)]; };
  const paint = (e) => {
    if (!drawing) return;
    const [x, y] = pos(e);
    const size = brush * (overlay.width / overlay.getBoundingClientRect().width);
    const o = overlay.getContext('2d');
    const mk = maskC.getContext('2d');
    o.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    o.fillStyle = '#E48AAE';
    mk.fillStyle = erasing ? '#000' : '#fff';
    for (const [ctx] of [[o], [mk]]) { ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fill(); }
    if (!erasing) hasMask = true;
  };
  overlay.addEventListener('pointerdown', (e) => { drawing = true; overlay.setPointerCapture(e.pointerId); paint(e); });
  overlay.addEventListener('pointermove', paint);
  overlay.addEventListener('pointerup', () => { drawing = false; });
  const clearMask = () => {
    overlay.getContext('2d').clearRect(0, 0, overlay.width, overlay.height);
    const m = maskC.getContext('2d'); m.fillStyle = '#000'; m.fillRect(0, 0, maskC.width, maskC.height); hasMask = false;
  };
  const brushBar = h('div.row', { style: { marginTop: '10px' } },
    h('b', { style: { fontSize: '.85rem' } }, '🖌️ Seleção de área'),
    h('input', { type: 'range', min: 8, max: 160, value: brush, style: { width: '140px' }, oninput: (e) => { brush = Number(e.target.value); } }),
    h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { erasing = e.target.checked; } }), 'borracha'),
    h('button.btn.sm.ghost', { onclick: clearMask }, 'limpar seleção'));

  const opt = h('div');
  const results = h('div.gallery', { style: { marginTop: '14px' } });
  const toolGrid = h('div.tools');
  const renderTools = () => toolGrid.replaceChildren(...TOOLS.map(([tid, e, label]) => h('button.tool' + (s.tool === tid ? '.on' : ''), { onclick: () => { s.tool = tid; s.toolOptions = {}; store.set('edit', { tool: tid, provider: s.provider, model_id: s.model_id }); renderTools(); renderOpts(); } }, h('span.e', e), label)));

  function renderOpts() {
    const o = s.toolOptions;
    const inp = (k, label, ph) => field(label, h('input', { value: o[k] || '', placeholder: ph || '', oninput: (e) => { o[k] = e.target.value; } }));
    const area = (k, label, ph) => field(label, h('textarea', { value: o[k] || '', placeholder: ph || '', oninput: (e) => { o[k] = e.target.value; } }));
    const slots = (roles) => refSlots(s.refs, () => {}, roles);
    const parts = {
      provador: () => [h('small', 'Envie a foto da roupa que a modelo vai vestir:'), slots(['roupa', 'roupa_costas', 'roupa_detalhe']), inp('fit', 'Caimento (opcional)', 'ex.: justo no corpo, comprimento midi')],
      cor: () => [h('div.grid2', inp('color', 'Nova cor', 'lavanda'), field('Tom exato', h('input', { type: 'color', value: o.hex || '#d9c8f0', oninput: (e) => { o.hex = e.target.value; } }))), inp('target', 'Qual peça', 'ex.: a saia (padrão: roupa principal)')],
      modelo: () => [inp('modelDesc', 'Descreva a nova modelo', 'ex.: pele negra, cabelo cacheado volumoso, curvilínea'), slots(['modelo'])],
      ambiente: () => [inp('envDesc', 'Novo ambiente', 'ex.: closet rosa com espelho'), h('button.btn.sm', { onclick: async () => { const r = await pickEnvironments(); if (r?.[0]) { o.envDesc = r[0].data.description + ' ' + Object.values(r[0].data.custom || {}).join(', '); if (r[0].data.refs?.length) s.refs.ambiente = r[0].data.refs; renderOpts(); } } }, '🌸 Escolher da biblioteca'), slots(['ambiente'])],
      acessorios: () => [inp('accessories', 'Acessórios', 'ex.: bolsa baguete branca e brincos de pérola'), slots(['acessorios', 'calcados'])],
      pose: () => [field('Nova pose', select(opts('pose'), null, (v) => { o.pose = opts('pose').find((p) => p.id === v)?.en; }, { empty: 'escolher…' })), inp('pose', 'ou descreva', 'ex.: mão no bolso, olhando para o lado')],
      angulo: () => [chips(opts('view').slice(0, 3), o.view || 'costas', (v) => { o.view = v; }), h('small', 'Para costas fiéis, envie a foto das costas da peça:'), slots(['roupa_costas', 'roupa_lateral']),
        h('button.btn.sm', { style: { marginTop: '8px' }, onclick: async () => { const { batch } = await POST('/api/edit/angles', { params: payload() }); watch(batch.id); toast('Gerando as 3 vistas…'); } }, '✨ Gerar as 3 vistas de uma vez')],
      catalogo: () => [chips([{ id: 'ghost', label: 'Manequim invisível' }, { id: 'flatlay', label: 'Flat lay (de cima)' }], o.mode || 'ghost', (v) => { o.mode = v; })],
      remover: () => [h('div.info-box', '🖌️ Pinte sobre o objeto na imagem.'), inp('object', 'O que remover', 'ex.: o fio do carregador no chão')],
      substituir: () => [h('div.info-box', '🖌️ Pinte sobre o objeto a substituir.'), inp('object', 'Objeto atual', 'o vaso'), inp('replacement', 'Trocar por', 'um buquê de peônias rosa')],
      local: () => [h('div.info-box', '🖌️ Pinte a área a editar. Fora dela, nada muda.'), area('instructions', 'O que fazer na área', 'ex.: alisar o amassado do tecido')],
      ampliar: () => [chips([{ id: 'local', label: 'Rápida e grátis (2×)' }, { id: 'ia', label: 'Com IA (re-renderizar em alta)' }], o.method || 'local', (v) => { o.method = v; }), h('small', 'A ampliação local não inventa detalhes; a com IA recria texturas finas usando o provedor escolhido (use resolução 4K no Gemini Pro).')],
      fundo: () => [chips([{ id: 'local', label: '💻 No computador (grátis)' }, { id: 'ia', label: '🤖 IA da OpenAI' }], o.method || 'local', (v) => { o.method = v; }),
        h('div.section-label', 'Novo fundo'),
        chips([{ id: 'transparente', label: 'Transparente' }, { id: 'branco', label: 'Branco' }, { id: '#FCE1EC', label: 'Rosa pastel' }, { id: '#ECE3FB', label: 'Lavanda' }, { id: '#F4E8DA', label: 'Bege' }], o.background || 'transparente', (v) => { o.background = v; }),
        h('label.switch', { style: { marginTop: '8px' } }, h('input', { type: 'checkbox', onchange: (e) => { o.shadow = e.target.checked; } }), 'Sombra suave')],
      anatomia: () => [inp('instructions', 'O que corrigir (opcional)', 'ex.: a mão esquerda tem dedos a mais')],
      embalado: () => [inp('packaging', 'Embalagem', 'dentro de uma caixa rosa com papel de seda e laço')],
      video: () => [area('instructions', 'Observações para o vídeo', 'ex.: deixar espaço acima da cabeça para texto')],
      livre: () => [area('instructions', 'Descreva a edição', '')],
    };
    opt.replaceChildren(...(parts[s.tool]?.() || []), h('div', { style: { height: '8px' } }));
  }

  function payload() {
    const { variations, ...p } = s;
    return { ...p, aspect: undefined };
  }
  function watch(bid) { const box = h('div', { style: { display: 'contents' } }); results.prepend(box); watchBatch(bid, box); }

  async function apply() {
    try {
      const p = payload();
      if (MASK_TOOLS.includes(s.tool) && !hasMask && s.tool !== 'local') toast('Dica: pinte a área para um resultado mais preciso');
      if (s.tool === 'local' && !hasMask) return toast('Pinte a área que quer editar', 'err');
      if (hasMask) {
        const [a] = (await POST('/api/assets', { dataUrl: maskC.toDataURL('image/png'), kind: 'mascara' })).assets;
        p.mask = a.id;
      }
      const { batch } = await POST('/api/edit', { params: p, variations: s.variations });
      watch(batch.id);
      toast('Editando… ✿');
    } catch (e) { toast(e.message, 'err'); }
  }

  const aiBox = h('div');
  const renderAi = () => aiBox.replaceChildren(aiControls(s, renderAi));
  renderAi();
  renderTools(); renderOpts();
  root.replaceChildren(
    h('div.page-head', h('div', h('h1', 'Edição ', h('span.sparkle', '🪄')), h('p', 'Ajuste detalhes mantendo a modelo, a roupa e a luz travadas.')), h('a.btn.ghost', { href: '#/editar' }, 'Trocar imagem')),
    h('div.editor',
      h('div', wrap, brushBar, src?.labels?.produto ? h('small', `Produto: ${src.labels.produto} · ${src.labels.cor || ''}`) : null, h('div.section-label', 'Resultados'), results),
      h('div', card('Ferramenta', '🧰', toolGrid),
        card('Opções', '✏️', opt, field('Instruções adicionais (opcional)', h('input', { placeholder: 'algo mais?', oninput: (e) => { s.userPrompt = e.target.value; } }))),
        card('Travar durante a edição', '🔒', locksControl(s.locks, () => {})),
        card('IA', '🤖', aiBox,
          field('Variações', select([1, 2, 3, 4].map((n) => ({ id: String(n), label: String(n) })), '1', (v) => { s.variations = Number(v); }, { empty: null }))),
        h('button.btn.primary.big', { style: { marginTop: '14px' }, onclick: apply }, '✿ Aplicar edição'))));
}

async function renderPickSource(root) {
  const { images } = await GET('/api/images?limit=60');
  const input = h('input', { type: 'file', accept: 'image/*', class: 'hidden', onchange: async (e) => { const [a] = await uploadFiles(e.target.files, 'origem'); location.hash = `#/editar/${a.id}`; } });
  root.replaceChildren(
    h('div.page-head', h('div', h('h1', 'Edição ', h('span.sparkle', '🪄')), h('p', 'Escolha uma imagem da galeria ou envie uma foto sua.')),
      h('button.btn.primary', { onclick: () => input.click() }, '⬆️ Enviar foto'), input),
    images.length ? h('div.gallery', images.map((i) => h('a.tile', { href: `#/editar/${i.id}` }, h('img', { src: imgThumb(i.id), loading: 'lazy' }))))
      : h('div.empty', h('div.big-e', '🖼️'), 'Ainda não há imagens. Gere no Estúdio ou envie uma foto.'));
}
