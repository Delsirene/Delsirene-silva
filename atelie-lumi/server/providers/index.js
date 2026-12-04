// Registro de provedores. Para adicionar um novo (ex.: Replicate, fal.ai, Ideogram),
// crie um arquivo com { id, label, models, supportsMask, nativeAspect, run() } e registre aqui.
import { gemini } from './gemini.js';
import { openai } from './openai.js';
import { flux } from './flux.js';
import { mock } from './mock.js';

export const PROVIDERS = { gemini, openai, flux, mock };

export function getProvider(id) {
  const p = PROVIDERS[id];
  if (!p) throw new Error(`Provedor desconhecido: ${id}`);
  return p;
}

export function providerCatalog(keyStatus = {}) {
  return Object.values(PROVIDERS).map((p) => ({
    id: p.id, label: p.label, models: p.models, supportsMask: p.supportsMask,
    configured: p.id === 'mock' ? true : !!keyStatus[p.id]?.configured,
  }));
}
