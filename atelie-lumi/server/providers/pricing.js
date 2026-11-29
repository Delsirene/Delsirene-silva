// Custos ESTIMADOS em US$ por imagem (tabela pública dos provedores no momento da escrita).
// Valores mudam com frequência — confira sempre o painel de cobrança do provedor.
export const PRICING = {
  'gemini-2.5-flash-image': { base: 0.039 },
  'gemini-3-pro-image-preview': { byRes: { '1K': 0.134, '2K': 0.134, '4K': 0.24 }, perRef: 0.0011 },
  'gpt-image-1.5': { byQuality: { baixa: 0.013, media: 0.05, alta: 0.2 }, perRef: 0.01 },
  'gpt-image-1': { byQuality: { baixa: 0.016, media: 0.063, alta: 0.25 }, perRef: 0.012 },
  'gpt-image-1-mini': { byQuality: { baixa: 0.006, media: 0.015, alta: 0.052 }, perRef: 0.004 },
  'flux-2-pro': { base: 0.03, perRef: 0.015, byRes: { '1K': 0.03, '2K': 0.06, '4K': 0.12 } },
  'flux-2-flex': { base: 0.06, perRef: 0.06 },
  'flux-kontext-pro': { base: 0.04 },
  'flux-kontext-max': { base: 0.08 },
  'flux-pro-1.1-ultra': { base: 0.06 },
  'mock-v1': { base: 0 },
};

export function estimateCost({ model, quality = 'alta', resolution = '2K', refCount = 0 }) {
  const p = PRICING[model];
  if (!p) return null;
  let c = p.base ?? 0;
  if (p.byQuality) c = p.byQuality[quality] ?? p.byQuality.alta;
  if (p.byRes) c = p.byRes[resolution] ?? c;
  c += (p.perRef || 0) * refCount;
  return Math.round(c * 10000) / 10000;
}

// Vídeo (Veo no Vertex AI): US$ por segundo, com e sem áudio.
export const VIDEO_PRICING = {
  'veo-3.1-generate-001': { audio: 0.4, mute: 0.2 },
  'veo-3.1-fast-generate-001': { audio: 0.15, mute: 0.1 },
  'veo-3.1-generate-preview': { audio: 0.4, mute: 0.2 },
  'veo-3.1-fast-generate-preview': { audio: 0.15, mute: 0.1 },
  'veo-3.0-generate-001': { audio: 0.4, mute: 0.2 },
  'veo-3.0-fast-generate-001': { audio: 0.15, mute: 0.1 },
  'mock-video-v1': { audio: 0, mute: 0 },
};

export function estimateVideoCost({ model, duration = 8, audio = true }) {
  const p = VIDEO_PRICING[model];
  if (!p) return null;
  return Math.round((audio ? p.audio : p.mute) * duration * 10000) / 10000;
}
