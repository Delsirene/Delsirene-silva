// Provedor de TESTE: gera uma imagem pastel simulada, sem IA e sem custo.
// Serve para testar fila, lote, galeria e ZIP antes de gastar créditos. Não é uma geração real.
import sharp from 'sharp';
import { ProviderError, sleep } from './base.js';
import { dimsFor } from '../services/images.js';

const PASTEL = ['#F9D9E3', '#E6DDF6', '#F6EBDD', '#DDEFE9', '#FBE7D3', '#E3ECF9'];
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export const mock = {
  id: 'mock',
  label: 'Teste (simulado, sem IA)',
  models: [{ id: 'mock-v1', label: 'Simulador — não gera foto real', maxRefs: 99, resolutions: ['1K'] }],
  supportsMask: true,
  nativeAspect: () => true,

  async run({ prompt, images = [], aspect, signal, attempt = 1, params = {} }) {
    await sleep(Number(params.mockDelay ?? 250), signal);
    if (params.mockFail && attempt <= params.mockFail) throw new ProviderError('Falha simulada (teste de nova tentativa)', { retryable: true, status: 503 });
    const { width, height } = dimsFor(aspect, '1K');
    const c1 = PASTEL[prompt.length % PASTEL.length];
    const c2 = PASTEL[(prompt.length + 2) % PASTEL.length];
    const lines = prompt.split('\n').slice(0, 6).map((l) => esc(l.slice(0, 60)));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <text x="50%" y="40%" font-family="sans-serif" font-size="${Math.round(width / 12)}" text-anchor="middle" fill="#B86B8A">✿ teste ✿</text>
      <text x="50%" y="47%" font-family="sans-serif" font-size="${Math.round(width / 28)}" text-anchor="middle" fill="#8A7A9A">${esc(aspect)} · ${images.length} ref.</text>
      ${lines.map((l, i) => `<text x="6%" y="${58 + i * 4}%" font-family="sans-serif" font-size="${Math.round(width / 48)}" fill="#7A6A88">${l}</text>`).join('')}
    </svg>`;
    return { images: [await sharp(Buffer.from(svg)).png().toBuffer()], meta: { simulated: true } };
  },
};
