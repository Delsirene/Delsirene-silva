// Google Gemini (Nano Banana / Nano Banana Pro) — excelente com múltiplas referências e proporções nativas.
import { httpJson, mimeOf, ProviderError } from './base.js';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const NATIVE_ASPECTS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];

export const gemini = {
  id: 'gemini',
  label: 'Google Gemini',
  models: [
    { id: 'gemini-3-pro-image-preview', label: 'Nano Banana Pro (Gemini 3 Pro Image) — máxima fidelidade', maxRefs: 14, resolutions: ['1K', '2K', '4K'] },
    { id: 'gemini-2.5-flash-image', label: 'Nano Banana (Gemini 2.5 Flash Image) — rápido e barato', maxRefs: 3, resolutions: ['1K'] },
  ],
  supportsMask: false,
  nativeAspect: (a) => NATIVE_ASPECTS.includes(a),

  async run({ key, model, prompt, images = [], aspect, resolution, seed, filter, signal }) {
    if (!key) throw new ProviderError('Chave do Google Gemini não configurada (Configurações → Provedores).');
    const parts = images.map((img) => ({ inlineData: { mimeType: mimeOf(img.buf), data: img.buf.toString('base64') } }));
    parts.push({ text: prompt });
    const imageConfig = {};
    if (NATIVE_ASPECTS.includes(aspect)) imageConfig.aspectRatio = aspect;
    if (model.includes('pro') && resolution) imageConfig.imageSize = resolution;
    const threshold = filter === 'minimo' ? 'BLOCK_ONLY_HIGH' : 'BLOCK_MEDIUM_AND_ABOVE';
    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig, ...(Number.isInteger(seed) ? { seed } : {}) },
      safetySettings: ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT']
        .map((category) => ({ category, threshold })),
    };
    const res = await httpJson(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    }, 'Google Gemini');
    const cand = res.candidates?.[0];
    const out = (cand?.content?.parts || []).filter((p) => p.inlineData?.data || p.inline_data?.data)
      .map((p) => Buffer.from((p.inlineData || p.inline_data).data, 'base64'));
    if (!out.length) {
      const reason = res.promptFeedback?.blockReason || cand?.finishReason || 'sem imagem na resposta';
      const txt = (cand?.content?.parts || []).map((p) => p.text).filter(Boolean).join(' ').slice(0, 200);
      throw new ProviderError(`Gemini não retornou imagem (${reason})${txt ? `: ${txt}` : ''}. Tente reformular o pedido.`, { retryable: reason === 'OTHER' || reason === 'sem imagem na resposta' });
    }
    return { images: out, meta: { usage: res.usageMetadata } };
  },
};
