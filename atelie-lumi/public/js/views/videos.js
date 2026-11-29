// VÍDEOS: todos os vídeos criados a partir das fotos, com player, aprovação e download.
import { h, toast, select, fmtDate } from '../ui.js';
import { GET, PATCH, DEL, fileUrl } from '../api.js';
import { openImage } from '../components/lightbox.js';
import { openCopyModal } from '../components/extras.js';

export async function renderVideos(root) {
  const f = { review: '', favorite: '', q: '' };
  const grid = h('div.lib-grid');
  const count = h('small');
  const qs = () => new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v))).toString();

  async function load() {
    const { videos, total } = await GET(`/api/videos?${qs()}&limit=120`);
    count.textContent = `${total} vídeo(s)`;
    if (!videos.length) {
      grid.replaceChildren(h('div.empty', { style: { gridColumn: '1/-1' } }, h('div.big-e', '🎬'), 'Nenhum vídeo ainda.', h('br'),
        h('small', 'Abra uma foto na Galeria e toque em "🎬 Criar vídeo", ou selecione várias e crie vídeos de todas.')));
      return;
    }
    grid.replaceChildren(...videos.map(card));
  }

  function card(v) {
    const L = v.labels || {};
    const fav = h('button.btn.sm.ghost', { onclick: async () => { v.favorite = !v.favorite; await PATCH(`/api/videos/${v.id}`, { favorite: v.favorite }); fav.textContent = v.favorite ? '♥' : '♡'; } }, v.favorite ? '♥' : '♡');
    const reviewBtn = (val, label, cls) => h(`button.btn.sm.${cls}${v.review === val ? '' : '.ghost'}`, { onclick: async () => { await PATCH(`/api/videos/${v.id}`, { review: val }); toast(val === 'aprovada' ? 'Aprovado ✓' : 'Rejeitado'); load(); } }, label);
    return h('div.lib-card',
      h('video', { src: fileUrl(`/api/videos/${v.id}/file`), controls: true, playsInline: true, preload: 'metadata', loop: true, style: { width: '100%', aspectRatio: v.aspect === '16:9' ? '16/9' : '9/16', objectFit: 'cover', background: '#000', display: 'block' } }),
      h('div.body',
        h('b', [L.produto, L.cor].filter((x) => x && x !== 'produto' && x !== 'original').join(' · ') || 'Vídeo'),
        h('small', `${fmtDate(v.created_at)} · ${v.duration}s · ${v.model}${v.cost ? ` · ≈ US$ ${v.cost}` : ''}`),
        v.warnings?.length ? h('div.warn-box', v.warnings.map((w) => h('div', '⚠️ ', w))) : null,
        v.review !== 'pendente' ? h('span.badge.' + (v.review === 'aprovada' ? 'aprovada' : 'rejeitada'), v.review === 'aprovada' ? '✓ aprovado' : '✕ rejeitado') : null,
        h('div.acts',
          reviewBtn('aprovada', '✓', 'ok'), reviewBtn('rejeitada', '✕', 'danger'), fav,
          h('a.btn.sm', { href: fileUrl(`/api/videos/${v.id}/file?download=1`) }, '⬇️'),
          h('button.btn.sm.ghost', { title: 'Textos para TikTok Shop', onclick: () => openCopyModal(v.source_image_id, { productName: L.produto !== 'produto' ? L.produto : '', color: L.cor !== 'original' ? L.cor : '' }) }, '✍️'),
          v.source_image_id?.startsWith('i_') ? h('button.btn.sm.ghost', { title: 'Ver foto de origem', onclick: () => openImage(v.source_image_id) }, '🖼️') : null,
          h('button.btn.sm.ghost', { title: 'Excluir', onclick: async () => { if (confirm('Excluir este vídeo?')) { await DEL(`/api/videos/${v.id}`); load(); } } }, '🗑'))));
  }

  root.replaceChildren(
    h('div.page-head', h('div', h('h1', 'Vídeos ', h('span.sparkle', '🎬')), h('p', 'Vídeos de provador criados a partir das suas fotos aprovadas.')),
      h('a.btn', { onclick: (e) => { e.currentTarget.href = fileUrl(`/api/videos/zip?${qs()}`); }, href: '#' }, '⬇️ Baixar todos (ZIP)')),
    h('div.row', { style: { marginBottom: '14px' } },
      h('input', { placeholder: '🔍 Buscar…', style: { flex: '1 1 220px' }, oninput: (e) => { f.q = e.target.value; clearTimeout(load.t); load.t = setTimeout(load, 300); } }),
      select([{ id: 'pendente', label: 'Pendentes' }, { id: 'aprovada', label: 'Aprovados' }, { id: 'rejeitada', label: 'Rejeitados' }], '', (v) => { f.review = v || ''; load(); }, { empty: 'Todos' }),
      h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { f.favorite = e.target.checked ? '1' : ''; load(); } }), '♥ favoritos'),
      count),
    grid);
  load();
}
