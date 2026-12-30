// CAMPANHAS: um "kit" salvo com modelos, ambientes, estilo, enquadramento e IA de uma coleção
// (ex.: "Verão Rosa", "Pijamas de inverno"), aplicável no Estúdio e na Produção com um clique.
import { h, toast, select, store } from '../ui.js';
import { GET, POST } from '../api.js';

export const STUDIO_KEYS = ['aspect', 'modelId', 'model', 'environmentId', 'environment', 'photoStyle', 'provider', 'model_id', 'quality', 'resolution', 'locks', 'userPrompt', 'folder_id'];
export const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, structuredClone(o[k])]));

export function applyCampaign(c, target) {
  const d = c.data || {};
  if ((target === 'studio' || target === 'both') && d.studio) store.set('studio', { ...(store.get('studio', {}) || {}), ...d.studio, promptOverride: null });
  if ((target === 'batch' || target === 'both') && d.batch) store.set('batch', { ...(store.get('batch', {}) || {}), ...d.batch });
}

export async function saveCampaign({ studio, batch }) {
  const name = prompt('Nome da campanha (ex.: Verão Rosa):');
  if (!name) return null;
  const existing = (await GET('/api/items?type=campanha')).items.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const data = { ...(existing?.data || {}), ...(studio ? { studio } : {}), ...(batch ? { batch } : {}) };
  const r = existing ? await (await import('../api.js')).PUT(`/api/items/${existing.id}`, { data }) : await POST('/api/items', { type: 'campanha', name, data, favorite: true });
  toast(`Campanha "${name}" salva ♥`);
  return r.item;
}

/** Barra com seletor de campanha + salvar, para o topo do Estúdio e da Produção. */
export async function campaignBar(target, getCurrent, onApplied) {
  const { items } = await GET('/api/items?type=campanha');
  return h('div.card', { style: { padding: '12px 16px', marginBottom: '14px' } }, h('div.row',
    h('b', { style: { fontSize: '.9rem' } }, '🎀 Campanha'),
    select(items.map((c) => ({ id: c.id, label: c.name })), null, (id) => {
      const c = items.find((x) => x.id === id);
      if (!c) return;
      applyCampaign(c, target);
      toast(`Campanha "${c.name}" aplicada ✿`);
      onApplied();
    }, { empty: items.length ? 'aplicar campanha…' : 'nenhuma campanha ainda' }),
    h('button.btn.sm.ghost', { onclick: async () => { const it = await saveCampaign(getCurrent()); if (it) onApplied(); } }, '♡ Salvar como campanha')));
}
