// Visualizador de imagem: detalhes, aprovar/rejeitar, comparar com o produto original,
// reutilizar configuração, editar, mover de pasta, baixar.
import { h, modal, toast, fmtDate, field } from '../ui.js';
import { GET, PATCH, DEL, POST, imgFull, imgThumb, fileUrl } from '../api.js';
import { openVideoModal, openCopyModal, openBackgroundModal } from './extras.js';

export async function openImage(id, { onChange } = {}) {
  const { image: img } = await GET(`/api/images/${id}`);
  const { folders } = await GET('/api/folders');
  const changed = () => onChange?.();
  const info = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });
  const reviewRow = h('div.row');

  const setReview = async (review) => {
    await PATCH(`/api/images/${id}`, { review });
    img.review = review; renderReview(); changed();
    toast(review === 'aprovada' ? 'Aprovada ✓' : review === 'rejeitada' ? 'Rejeitada' : 'Marcada como pendente');
  };
  const renderReview = () => reviewRow.replaceChildren(
    h('button.btn.ok' + (img.review === 'aprovada' ? '' : '.ghost'), { onclick: () => setReview('aprovada') }, '✓ Aprovar'),
    h('button.btn.danger' + (img.review === 'rejeitada' ? '' : '.ghost'), { onclick: () => setReview('rejeitada') }, '✕ Rejeitar'),
    h('button.btn.ghost', { onclick: async () => { img.favorite = !img.favorite; await PATCH(`/api/images/${id}`, { favorite: img.favorite }); favBtn.textContent = img.favorite ? '♥' : '♡'; changed(); } }, favBtn));
  const favBtn = h('span', img.favorite ? '♥' : '♡');
  renderReview();

  const L = img.labels || {};
  const labelTxt = ['produto', 'cor', 'modelo', 'ambiente', 'angulo', 'pose', 'edicao'].filter((k) => L[k]).map((k) => h('span.badge', { style: { background: 'var(--bg2)' } }, L[k]));
  info.append(
    reviewRow,
    h('div.row', labelTxt),
    img.warnings?.length ? h('div.warn-box', img.warnings.map((w) => h('div', '⚠️ ', w))) : null,
    h('div.row',
      h('button.btn.primary', { onclick: () => compare(img) }, '⚖️ Comparar com original'),
      h('a.btn', { href: `#/editar/${id}`, onclick: () => m.close() }, '🪄 Editar'),
      h('button.btn', { onclick: () => { sessionStorage.setItem('lumi.reuse', JSON.stringify(img.params)); m.close(); location.hash = '#/criar'; toast('Configuração recuperada no Estúdio ✿'); } }, '♻️ Reutilizar config.'),
      h('a.btn', { href: fileUrl(`/api/images/${id}/file?download=1`) }, '⬇️ Baixar')),
    h('div.row',
      h('button.btn', { onclick: () => openVideoModal([id], { title: `Vídeo · ${L.produto || 'foto'}` }) }, '🎬 Criar vídeo'),
      h('button.btn', { onclick: () => openCopyModal(id, { productName: L.produto !== 'produto' ? L.produto : '', color: L.cor !== 'original' ? L.cor : (img.params?.product?.color?.name || ''), notes: img.params?.product?.notes || '' }) }, '✍️ Textos TikTok Shop'),
      h('button.btn', { onclick: () => openBackgroundModal(id) }, '✂️ Tirar fundo')),
    field('Pasta', h('select', { onchange: async (e) => { await PATCH(`/api/images/${id}`, { folder_id: e.target.value || null }); toast('Movida ✓'); changed(); } },
      h('option', { value: '' }, 'Sem pasta'), folders.map((f) => h('option', { value: f.id, selected: f.id === img.folder_id }, f.name)))),
    field('Anotação', h('input', { value: img.note || '', placeholder: 'ex.: usar no vídeo de segunda', onchange: (e) => PATCH(`/api/images/${id}`, { note: e.target.value }) })),
    h('dl.kv', h('dt', 'Provedor'), h('dd', `${img.provider} · ${img.model}`), h('dt', 'Tamanho'), h('dd', `${img.width} × ${img.height}`),
      h('dt', 'Custo'), h('dd', img.cost != null ? `≈ US$ ${img.cost}` : 'n/d'), h('dt', 'Criada'), h('dd', fmtDate(img.created_at)),
      img.parent_id ? [h('dt', 'Origem'), h('dd', h('a', { href: '#', onclick: (e) => { e.preventDefault(); m.close(); openImage(img.parent_id, { onChange }); } }, 'ver imagem original'))] : null),
    h('details', h('summary', { style: { cursor: 'pointer', fontWeight: 700, fontSize: '.85rem' } }, 'Prompt usado'), h('pre.prompt', img.prompt || '')),
    h('button.btn.danger.sm', { onclick: async () => { if (!confirm('Excluir esta imagem definitivamente?')) return; await DEL(`/api/images/${id}`); m.close(); changed(); toast('Excluída'); } }, '🗑 Excluir'));

  const big = h('div.big', h('img', { src: imgFull(id), alt: '' }));
  const m = modal('Imagem', h('div.lightbox', big, info), { wide: true });
}

/** Comparação lado a lado: foto original do produto × imagem gerada, com aprovação. */
export async function compare(img) {
  const data = await GET(`/api/images/${img.id}/compare`);
  const origs = data.originals;
  let cur = origs[0];
  const slider = h('div');
  const renderSlider = () => {
    if (!cur) { slider.replaceChildren(); return; }
    const top = h('div.top', h('img', { src: imgFull(cur.id) }));
    const range = h('input', { type: 'range', min: 0, max: 100, value: 50, oninput: (e) => { top.style.clipPath = `inset(0 ${100 - e.target.value}% 0 0)`; } });
    top.style.clipPath = 'inset(0 50% 0 0)';
    slider.replaceChildren(h('div.section-label', 'Sobrepor (arraste)'), h('div.slider-cmp', h('img', { src: imgFull(img.id) }), top, range));
  };
  const left = origs.length
    ? h('figure', h('div.origs', h('img', { src: imgFull(cur.id), id: 'cmpOrig' }),
      h('div.row', origs.map((o) => h('img', { src: imgThumb(o.id), title: o.label, style: { width: '54px', height: '68px', objectFit: 'cover', borderRadius: '10px', cursor: 'pointer' }, onclick: () => { cur = o; document.getElementById('cmpOrig').src = imgFull(o.id); renderSlider(); } })))),
      h('figcaption', 'Produto original'))
    : h('figure', h('div.empty', 'Esta imagem não usou foto de referência da roupa.'), h('figcaption', 'Produto original'));
  const checklist = ['Cor idêntica', 'Modelagem / comprimento', 'Decote e alças/mangas', 'Estampa e escala', 'Sem bolsos/botões/zíperes inventados', 'Costuras e acabamentos'];
  const body = h('div',
    h('div.compare', left, h('figure', h('img', { src: imgFull(img.id) }), h('figcaption', 'Imagem gerada'))),
    h('div.card', { style: { marginTop: '14px' } },
      h('div.section-label', 'Checklist de fidelidade'),
      h('div.chips', checklist.map((c) => h('label.chip', h('input', { type: 'checkbox' }), c))),
      img.warnings?.length ? h('div.warn-box', { style: { marginTop: '10px' } }, img.warnings.map((w) => h('div', '⚠️ ', w))) : null,
      h('div.row', { style: { marginTop: '14px' } },
        h('button.btn.ok', { onclick: async () => { await PATCH(`/api/images/${img.id}`, { review: 'aprovada' }); toast('Aprovada para exportação ✓', 'ok'); m.close(); } }, '✓ Aprovar para exportação'),
        h('button.btn.danger', { onclick: async () => { await PATCH(`/api/images/${img.id}`, { review: 'rejeitada' }); toast('Rejeitada'); m.close(); } }, '✕ Rejeitar'),
        h('a.btn', { href: `#/editar/${img.id}`, onclick: () => m.close() }, '🪄 Corrigir na edição'))),
    origs.length ? slider : null);
  const m = modal('Comparar com o produto original', body, { wide: true });
  renderSlider();
}

export { POST };
