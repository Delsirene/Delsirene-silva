import { GET } from './api.js';
let meta = null;
export async function getMeta(force = false) {
  if (!meta || force) meta = await GET('/api/meta');
  return meta;
}
export const opts = (group) => meta.options[group];
export const labelOf = (group, id) => meta.options[group]?.find((x) => x.id === id)?.label || id;

/** Lista de provedores/modelos para selects. */
export function providerModels() {
  return meta.providers.flatMap((p) => p.models.map((m) => ({ provider: p.id, providerLabel: p.label, configured: p.configured, ...m })));
}
