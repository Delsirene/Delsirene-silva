// OpenAI GPT Image — muito bom em edição com máscara e fidelidade de entrada alta.
import { httpJson, ProviderError, mimeOf } from './base.js';
import { cropToAspect, ASPECTS } from '../services/images.js';

const API = 'https://api.openai.com/v1/images';
const Q = { baixa: 'low', media: 'medium', alta: 'high' };

function sizeFor(aspect) {
  const a = ASPECTS[aspect] || ASPECTS['9:16'];
  if (a.w === a.h) return '1024x1024';
  return a.h > a.w ? '1024x1536' : '1536x1024';
}

export const openai = {
  id: 'openai',
  label: 'OpenAI',
  models: [
    { id: 'gpt-image-1.5', label: 'GPT Image 1.5', maxRefs: 16, resolutions: ['1K'] },
    { id: 'gpt-image-1', label: 'GPT Image 1', maxRefs: 16, resolutions: ['1K'] },
    { id: 'gpt-image-1-mini', label: 'GPT Image 1 Mini — econômico', maxRefs: 16, resolutions: ['1K'] },
  ],
  supportsMask: true,
  nativeAspect: (a) => ['1:1', '2:3', '3:2'].includes(a),

  async run({ key, model, prompt, images = [], mask, aspect, quality, filter, signal, settings }) {
    if (!key) throw new ProviderError('Chave da OpenAI não configurada (Configurações → Provedores).');
    const size = sizeFor(aspect);
    const headers = { authorization: `Bearer ${key}` };
    let res;
    if (!images.length) {
      res = await httpJson(`${API}/generations`, {
        method: 'POST', signal, headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ model, prompt, size, quality: Q[quality] || 'high', n: 1, output_format: 'png', ...(filter === 'minimo' ? { moderation: 'low' } : {}) }),
      }, 'OpenAI');
    } else {
      const send = async (withFidelity) => {
        const fd = new FormData();
        fd.append('model', model);
        fd.append('prompt', prompt);
        fd.append('size', size);
        fd.append('quality', Q[quality] || 'high');
        fd.append('n', '1');
        if (withFidelity) fd.append('input_fidelity', 'high');
        images.forEach((img, i) => {
          const mt = mimeOf(img.buf);
          fd.append('image[]', new Blob([img.buf], { type: mt }), `ref${i}.${mt.split('/')[1]}`);
        });
        if (mask) fd.append('mask', new Blob([mask], { type: 'image/png' }), 'mask.png');
        return httpJson(`${API}/edits`, { method: 'POST', signal, headers, body: fd }, 'OpenAI');
      };
      const fidelity = settings?.openaiInputFidelity !== false && model !== 'gpt-image-1-mini';
      try {
        res = await send(fidelity);
      } catch (e) {
        if (fidelity && e.status === 400 && /input_fidelity/i.test(e.message)) res = await send(false);
        else throw e;
      }
    }
    const b64 = res.data?.[0]?.b64_json;
    if (!b64) throw new ProviderError('OpenAI não retornou imagem.', { retryable: true });
    const buf = await cropToAspect(Buffer.from(b64, 'base64'), aspect);
    return { images: [buf], meta: { usage: res.usage, size } };
  },
};
