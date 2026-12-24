// FLUX (Black Forest Labs) — FLUX.2 com várias referências, Kontext para edição, Ultra "raw" para realismo.
import { httpJson, ProviderError, sleep } from './base.js';
import { dimsFor } from '../services/images.js';

const API = 'https://api.bfl.ai/v1';

export const flux = {
  id: 'flux',
  label: 'FLUX (Black Forest Labs)',
  models: [
    { id: 'flux-2-pro', label: 'FLUX.2 [pro] — várias referências', maxRefs: 8, resolutions: ['1K', '2K'] },
    { id: 'flux-2-flex', label: 'FLUX.2 [flex] — mais detalhe', maxRefs: 10, resolutions: ['1K', '2K'] },
    { id: 'flux-kontext-pro', label: 'FLUX.1 Kontext [pro] — edição', maxRefs: 1, resolutions: ['1K'] },
    { id: 'flux-kontext-max', label: 'FLUX.1 Kontext [max] — edição premium', maxRefs: 1, resolutions: ['1K'] },
    { id: 'flux-pro-1.1-ultra', label: 'FLUX 1.1 [pro] Ultra (modo raw, realista)', maxRefs: 1, resolutions: ['4K'] },
  ],
  supportsMask: false,
  nativeAspect: () => true,

  async run({ key, model, prompt, images = [], aspect, resolution, seed, filter, signal }) {
    if (!key) throw new ProviderError('Chave da Black Forest Labs (FLUX) não configurada (Configurações → Provedores).');
    const tolerance = filter === 'minimo' ? 5 : 2;
    const body = { prompt, output_format: 'png', safety_tolerance: tolerance, ...(Number.isInteger(seed) ? { seed } : {}) };
    const b64 = images.map((i) => i.buf.toString('base64'));
    if (model.startsWith('flux-2')) {
      const { width, height } = dimsFor(aspect, resolution === '1K' ? '1K' : '2K');
      // FLUX.2 limita a ~4 MP
      const scale = Math.min(1, Math.sqrt(4_000_000 / (width * height)));
      body.width = Math.round((width * scale) / 16) * 16;
      body.height = Math.round((height * scale) / 16) * 16;
      b64.forEach((d, i) => { body[i === 0 ? 'input_image' : `input_image_${i + 1}`] = d; });
    } else if (model.startsWith('flux-kontext')) {
      body.aspect_ratio = aspect;
      if (b64[0]) body.input_image = b64[0];
    } else {
      body.aspect_ratio = aspect;
      body.raw = true;
      if (b64[0]) body.image_prompt = b64[0];
    }
    const sub = await httpJson(`${API}/${model}`, {
      method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-key': key, accept: 'application/json' },
      body: JSON.stringify(body),
    }, 'FLUX');
    const pollUrl = sub.polling_url || `${API}/get_result?id=${sub.id}`;
    const started = Date.now();
    for (;;) {
      await sleep(1500, signal);
      const r = await httpJson(pollUrl, { headers: { 'x-key': key, accept: 'application/json' }, signal }, 'FLUX');
      if (r.status === 'Ready') {
        const url = r.result?.sample;
        const img = await fetch(url, { signal });
        if (!img.ok) throw new ProviderError(`FLUX: falha ao baixar a imagem (${img.status})`, { retryable: true });
        return { images: [Buffer.from(await img.arrayBuffer())], meta: { id: sub.id, cost: sub.cost } };
      }
      if (['Request Moderated', 'Content Moderated'].includes(r.status)) throw new ProviderError('FLUX recusou o pedido pela política de conteúdo do provedor. Reformule o pedido.');
      if (r.status === 'Error' || r.status === 'Task not found') throw new ProviderError(`FLUX: ${r.status}`, { retryable: true });
      if (Date.now() - started > 5 * 60_000) throw new ProviderError('FLUX: tempo esgotado aguardando a imagem.', { retryable: true });
    }
  },
};
