// GALERIA: pastas, busca, filtros, seleção múltipla, aprovação e download em ZIP.
import { h, toast, select, chips } from '../ui.js';
import { GET, POST, PUT, DEL, imgThumb, fileUrl } from '../api.js';
import { openImage } from '../components/lightbox.js';
import { openVideoModal } from '../components/extras.js';

const FOLDER_COLORS = ['#F6BFD3', '#DCCFF4', '#F4E8DA', '#D5EFE6', '#FCE1D0', '#CFE3F7', '#FFF1B8'];

export async function renderGallery(root, query = {}) {
  const f = { folder: query.folder || '', q: '', review: '', favorite: '', provider: '', batch: query.batch || '' };
  let offset = 0;
  let total = 0;
  let selecting = false;
  const selected = new Set();
  const foldersEl = h('div.folders');
  const grid = h('div.gallery');
  const more = h('div', { style: { textAlign: 'center', marginTop: '16px' } });
  const bulk = h('div.card.hidden', { style: { position: 'sticky', top: '10px', zIndex: 6, marginBottom: '12px' } });
  const countEl = h('small');
  let folders = [];

  async function loadFolders() {
    const r = await GET('/api/folders');
    folders = r.folders;
    const item = (id, name, color, n) => h('div.folder' + (f.folder === id ? '.on' : ''), {
      onclick: () => { f.folder = id; f.batch = ''; loadFolders(); reload(); },
      ondragover: (e) => e.preventDefault(),
      ondrop: async (e) => { e.preventDefault(); const imgId = e.dataTransfer.getData('text/lumi-image'); if (imgId && id !== '') { await POST('/api/images/bulk', { ids: [imgId], action: 'move', value: id === 'none' ? null : id }); toast('Movida ✓'); loadFolders(); reload(); } },
    }, h('span.sw', { style: { background: color } }), name, h('span.n', n ?? ''));
    foldersEl.replaceChildren(
      item('', 'Todas as imagens', 'linear-gradient(135deg,#F6BFD3,#DCCFF4)'),
      item('none', 'Sem pasta', '#eee', r.unfiled),
      ...folders.map((x) => {
        const el = item(x.id, x.name, x.color, x.count);
        if (f.folder === x.id) el.append(h('span', { style: { marginLeft: '6px', display: 'flex', gap: '2px' } },
          h('button.btn.icon.ghost.sm', { title: 'Renomear', onclick: async (e) => { e.stopPropagation(); const name = prompt('Novo nome:', x.name); if (name) { await PUT(`/api/folders/${x.id}`, { name }); loadFolders(); } } }, '✎'),
          h('button.btn.icon.ghost.sm', { title: 'Excluir pasta', onclick: async (e) => { e.stopPropagation(); if (confirm('Excluir a pasta? As imagens continuam na galeria, sem pasta.')) { await DEL(`/api/folders/${x.id}`); f.folder = ''; loadFolders(); reload(); } } }, '🗑')));
        return el;
      }),
      h('button.btn.sm.ghost', { style: { marginTop: '8px' }, onclick: async () => { const name = prompt('Nome da nova pasta:'); if (!name) return; await POST('/api/folders', { name, color: FOLDER_COLORS[folders.length % FOLDER_COLORS.length] }); loadFolders(); } }, '+ Nova pasta'));
  }

  const qs = () => new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v))).toString();
  async function load() {
    const r = await GET(`/api/images?${qs()}&limit=60&offset=${offset}`);
    total = r.total;
    countEl.textContent = `${total} imagem(ns)`;
    if (!offset && !r.images.length) grid.replaceChildren(h('div.empty', { style: { gridColumn: '1/-1' } }, h('div.big-e', '🌷'), 'Nada por aqui ainda.'));
    for (const img of r.images) grid.append(tile(img));
    offset += r.images.length;
    more.replaceChildren(offset < total ? h('button.btn', { onclick: load }, 'Carregar mais') : '');
  }
  function reload() { offset = 0; grid.replaceChildren(); load(); }

  function tile(img) {
    const el = h('div.tile' + (selected.has(img.id) ? '.selected' : ''), {
      draggable: true, ondragstart: (e) => e.dataTransfer.setData('text/lumi-image', img.id),
      onclick: () => {
        if (!selecting) return openImage(img.id, { onChange: () => { reload(); loadFolders(); } });
        selected.has(img.id) ? selected.delete(img.id) : selected.add(img.id);
        el.classList.toggle('selected'); renderBulk();
      },
    }, h('img', { src: imgThumb(img.id), loading: 'lazy' }),
    h('div.badges', h('span', img.favorite ? h('span.badge', '♥') : null), h('span', { style: { display: 'flex', gap: '4px' } },
      img.warnings?.length ? h('span.badge.warn', '⚠️') : null,
      img.review !== 'pendente' ? h('span.badge.' + img.review, img.review === 'aprovada' ? '✓ aprovada' : '✕ rejeitada') : null)),
    img.labels?.produto ? h('div.lbl', [img.labels.produto, img.labels.cor, img.labels.angulo].filter(Boolean).join(' · ')) : null,
    selecting ? h('div.sel', '✓') : null);
    return el;
  }

  function renderBulk() {
    bulk.classList.toggle('hidden', !selecting);
    const ids = [...selected];
    const act = (action, value, msg) => async () => {
      if (!ids.length) return toast('Selecione imagens');
      if (action === 'delete' && !confirm(`Excluir ${ids.length} imagem(ns) definitivamente?`)) return;
      await POST('/api/images/bulk', { ids, action, value });
      toast(msg); selected.clear(); renderBulk(); reload(); loadFolders();
    };
    bulk.replaceChildren(h('div.row', h('b', `${ids.length} selecionada(s)`),
      h('button.btn.sm.ghost', { onclick: async () => { const r = await GET(`/api/images?${qs()}&limit=500`); r.images.forEach((i) => selected.add(i.id)); renderBulk(); reload(); } }, 'selecionar todas'),
      h('span.spacer'),
      h('button.btn.sm.ok', { onclick: act('review', 'aprovada', 'Aprovadas ✓') }, '✓ Aprovar'),
      h('button.btn.sm.danger', { onclick: act('review', 'rejeitada', 'Rejeitadas') }, '✕ Rejeitar'),
      h('button.btn.sm', { onclick: act('favorite', true, 'Favoritadas ♥') }, '♥'),
      select([{ id: '__none', label: 'Sem pasta' }, ...folders.map((x) => ({ id: x.id, label: x.name }))], null, (v) => act('move', v === '__none' ? null : v, 'Movidas ✓')(), { empty: '📁 Mover para…' }),
      h('a.btn.sm', { href: ids.length ? fileUrl(`/api/images/zip?ids=${ids.join(',')}`) : '#', onclick: (e) => { if (!ids.length) { e.preventDefault(); toast('Selecione imagens'); } } }, '⬇️ ZIP'),
      h('button.btn.sm', { onclick: () => (ids.length ? openVideoModal(ids, { title: `Vídeos (${ids.length})` }) : toast('Selecione imagens')) }, '🎬 Vídeos'),
      h('button.btn.sm.danger', { onclick: act('delete', null, 'Excluídas') }, '🗑')));
  }

  const filters = h('div.row', { style: { marginBottom: '14px' } },
    h('input', { placeholder: '🔍 Buscar por produto, cor, prompt, anotação…', style: { flex: '1 1 240px' }, oninput: (e) => { f.q = e.target.value; clearTimeout(filters.t); filters.t = setTimeout(reload, 300); } }),
    select([{ id: 'pendente', label: 'Pendentes' }, { id: 'aprovada', label: 'Aprovadas' }, { id: 'rejeitada', label: 'Rejeitadas' }], '', (v) => { f.review = v || ''; reload(); }, { empty: 'Todas as revisões' }),
    h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { f.favorite = e.target.checked ? '1' : ''; reload(); } }), '♥ favoritas'),
    h('button.btn.sm', { onclick: () => { selecting = !selecting; selected.clear(); renderBulk(); reload(); } }, '☑️ Selecionar'),
    h('a.btn.sm', { onclick: (e) => { e.currentTarget.href = fileUrl(`/api/images/zip?${qs()}`); } , href: '#' }, '⬇️ Baixar visíveis'),
    countEl);

  await loadFolders();
  load();
  root.replaceChildren(
    h('div.page-head', h('div', h('h1', 'Galeria ', h('span.sparkle', '🗂️')), h('p', 'Todas as suas imagens salvas, organizadas em pastas. Arraste uma imagem para uma pasta para mover.'))),
    f.batch ? h('div.info-box', { style: { marginBottom: '12px' } }, 'Mostrando imagens de uma produção. ', h('a', { href: '#/galeria' }, 'ver todas')) : null,
    h('div.gal-layout', h('div.card', { style: { padding: '12px' } }, foldersEl), h('div', filters, bulk, grid, more)));
}
