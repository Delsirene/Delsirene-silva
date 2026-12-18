// Seletores da biblioteca (ambientes e modelos) usados no Estúdio, Edição e Produção.
import { h, modal, chips } from '../ui.js';
import { GET, imgThumb } from '../api.js';
import { getMeta } from '../state.js';

const ENV_EMOJI = { quarto: '🛏️', closet: '👗', sala: '🛋️', hotel: '🏨', boutique: '🛍️', estudio: '📸', externo: '🌷', banheiro: '🛁', cozinha: '☕' };
const PASTELS = ['#FCE1EC', '#EEE6FB', '#F6EBDD', '#DDF1EA', '#FDE7D6', '#E4ECFA'];
export const coverStyle = (item, i = 0) => {
  const ref = item.data?.refs?.[0];
  return ref ? { backgroundImage: `url(${imgThumb(ref)})` } : { background: `linear-gradient(135deg, ${PASTELS[i % 6]}, ${PASTELS[(i + 2) % 6]})` };
};
export const envEmoji = (c) => ENV_EMOJI[c] || '✿';

/** Abre a biblioteca para escolher 1 (ou vários) ambientes. */
export async function pickEnvironments({ multi = false, selected = [] } = {}) {
  const meta = await getMeta();
  const { items } = await GET('/api/items?type=ambiente');
  return new Promise((resolve) => {
    let cat = '';
    let q = '';
    let favOnly = false;
    let chosen = [...selected];
    const grid = h('div.lib-grid');
    const render = () => {
      const list = items.filter((i) => (!cat || i.category === cat) && (!favOnly || i.favorite) && (!q || (i.name + JSON.stringify(i.data)).toLowerCase().includes(q)));
      grid.replaceChildren(...list.map((it, i) => h('div.lib-card' + (chosen.includes(it.id) ? '.picked' : ''), {
        style: { cursor: 'pointer' },
        onclick: () => {
          if (!multi) { resolve([it]); m.close(); return; }
          chosen = chosen.includes(it.id) ? chosen.filter((x) => x !== it.id) : [...chosen, it.id];
          render();
        },
      }, h('div.cover', { style: coverStyle(it, i) }, it.data?.refs?.length ? null : envEmoji(it.category), it.favorite ? h('span.fav', { style: { display: 'grid', placeItems: 'center' } }, '♥') : null),
      h('div.body', h('b', it.name), h('small', meta.envCategories[it.category] || '')))));
      if (!list.length) grid.append(h('div.empty', 'Nenhum ambiente aqui ainda.'));
    };
    const catList = [{ id: '', label: 'Todos' }, ...Object.entries(meta.envCategories).map(([id, label]) => ({ id, label: `${envEmoji(id)} ${label}` }))];
    const body = h('div',
      h('div.row', { style: { marginBottom: '10px' } },
        h('input', { placeholder: 'Buscar ambiente…', oninput: (e) => { q = e.target.value.toLowerCase(); render(); }, style: { flex: 1 } }),
        h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { favOnly = e.target.checked; render(); } }), '♥ favoritos')),
      h('div', { style: { marginBottom: '12px' } }, chips(catList, '', (v) => { cat = v; render(); })),
      grid,
      multi ? h('div.row', { style: { marginTop: '14px', justifyContent: 'flex-end' } }, h('button.btn.primary', { onclick: () => { resolve(items.filter((i) => chosen.includes(i.id))); m.close(); } }, 'Usar selecionados')) : null);
    const m = modal(multi ? 'Escolher ambientes' : 'Biblioteca de ambientes', body, { wide: true, onClose: () => resolve(null) });
    render();
  });
}
