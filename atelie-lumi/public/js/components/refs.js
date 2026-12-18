// Campos independentes de referência: roupa (frente/costas/lateral/detalhe), modelo, ambiente,
// acessórios, calçados e estilo. Aceita clique, arrastar e soltar e colar (Ctrl+V).
import { h, toast } from '../ui.js';
import { uploadFiles, imgThumb } from '../api.js';

export const REF_HINTS = {
  roupa: 'Foto da peça (frente)', roupa_costas: 'Costas da peça', roupa_lateral: 'Lateral da peça', roupa_detalhe: 'Tecido / estampa',
  modelo: 'Rosto/corpo da modelo', ambiente: 'Foto do ambiente', acessorios: 'Bolsas, joias…', calcados: 'Sapatos', estilo: 'Luz e cores',
};
const ICONS = { roupa: '👗', roupa_costas: '🔙', roupa_lateral: '↔️', roupa_detalhe: '🧵', modelo: '💁‍♀️', ambiente: '🛋️', acessorios: '👜', calcados: '👠', estilo: '🎞️', produto: '🎁' };

export function refSlots(refs, onchange, roles = Object.keys(REF_HINTS)) {
  const wrap = h('div.refs');
  const render = () => wrap.replaceChildren(...roles.map((role) => slot(role)));
  function slot(role) {
    const ids = refs[role] || [];
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden', onchange: (e) => add(role, e.target.files) });
    const el = h('div.ref-slot',
      h('div.ref-head', h('span', ICONS[role] || '•', ' ', REF_HINTS[role] || role), ids.length ? h('span', ids.length) : null),
      h('div.ref-thumbs', ids.map((id) => h('div.t', h('img', { src: imgThumb(id), loading: 'lazy' }), h('button', { type: 'button', title: 'Remover', onclick: () => { refs[role] = ids.filter((x) => x !== id); onchange(refs); render(); } }, '✕')))),
      h('button.ref-add', { type: 'button', onclick: () => input.click() }, '+ enviar'), input);
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drag'); });
    el.addEventListener('dragleave', () => el.classList.remove('drag'));
    el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('drag'); const id = e.dataTransfer.getData('text/lumi-image'); if (id) { refs[role] = [...ids, id]; onchange(refs); render(); } else add(role, e.dataTransfer.files); });
    el.tabIndex = 0;
    el.addEventListener('paste', (e) => add(role, [...e.clipboardData.files]));
    return el;
  }
  async function add(role, files) {
    files = [...(files || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    try {
      toast(`Enviando ${files.length} imagem(ns)…`);
      const assets = await uploadFiles(files, role);
      refs[role] = [...(refs[role] || []), ...assets.map((a) => a.id)];
      onchange(refs); render();
    } catch (e) { toast(e.message, 'err'); }
  }
  render();
  return wrap;
}
