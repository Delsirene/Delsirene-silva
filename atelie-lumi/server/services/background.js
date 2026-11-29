// TIRAR FUNDO com um clique.
// "local": roda no próprio computador, grátis, preserva a pessoa/peça pixel a pixel (@imgly, opcional).
// "ia": usa a OpenAI (GPT Image) com fundo transparente — alternativa se o módulo local não instalar.
import sharp from 'sharp';
import { ProviderError, mimeOf } from '../providers/base.js';
import { httpJson } from '../providers/base.js';

let imgly;
export async function localAvailable() {
  if (imgly === undefined) {
    try { imgly = await import('@imgly/background-removal-node'); } catch { imgly = null; }
  }
  return !!imgly;
}

async function removeLocal(buf) {
  if (!(await localAvailable())) throw new ProviderError('A remoção de fundo local não está instalada neste computador. Use o modo "IA" ou rode npm install novamente.');
  const png = await sharp(buf).png().toBuffer();
  const blob = await imgly.removeBackground(new Blob([png], { type: 'image/png' }), { model: 'medium', output: { format: 'image/png' } });
  return Buffer.from(await blob.arrayBuffer());
}

async function removeWithAI(buf, { key, model, signal }) {
  if (!key) throw new ProviderError('Para tirar o fundo com IA, cadastre a chave da OpenAI em Ajustes.');
  const fd = new FormData();
  fd.append('model', model || 'gpt-image-1');
  fd.append('prompt', 'Remove the background completely, leaving only the person and the clothing on a fully transparent background. Keep the subject, garment, colors and every detail exactly identical.');
  fd.append('background', 'transparent');
  fd.append('output_format', 'png');
  fd.append('quality', 'high');
  fd.append('input_fidelity', 'high');
  fd.append('image[]', new Blob([buf], { type: mimeOf(buf) }), 'foto.png');
  const r = await httpJson('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: fd, signal }, 'OpenAI');
  const b64 = r.data?.[0]?.b64_json;
  if (!b64) throw new ProviderError('OpenAI não retornou a imagem sem fundo.', { retryable: true });
  // devolve no tamanho original
  const { width, height } = await sharp(buf).metadata();
  return sharp(Buffer.from(b64, 'base64')).resize(width, height, { fit: 'fill' }).png().toBuffer();
}

/** Aplica o novo fundo (transparente, branco ou cor) e, se pedido, uma sombra suave no chão. */
export async function composeBackground(cutout, { background = 'transparente', shadow = false } = {}) {
  const { width, height } = await sharp(cutout).metadata();
  const layers = [];
  if (shadow) {
    const alpha = await sharp(cutout).ensureAlpha().extractChannel(3).toBuffer();
    const shadowImg = await sharp({ create: { width, height, channels: 3, background: '#5A4560' } })
      .joinChannel(await sharp(alpha).linear(0.22, 0).blur(Math.max(4, width / 90)).toBuffer()).png().toBuffer();
    layers.push({ input: shadowImg, top: Math.round(height * 0.012), left: Math.round(width * 0.01) });
  }
  layers.push({ input: cutout });
  if (background === 'transparente' || !background) {
    return sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png().toBuffer();
  }
  const color = background === 'branco' ? '#FFFFFF' : background;
  return sharp({ create: { width, height, channels: 3, background: color } }).composite(layers).png().toBuffer();
}

export async function removeBackground(buf, { method = 'local', key, model, signal, background, shadow } = {}) {
  const cutout = method === 'ia' ? await removeWithAI(buf, { key, model, signal }) : await removeLocal(buf);
  return composeBackground(cutout, { background, shadow });
}
