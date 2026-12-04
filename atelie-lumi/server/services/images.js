import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { newId, now } from '../db.js';

export const ASPECTS = {
  '9:16': { w: 9, h: 16, label: 'Stories / TikTok (9:16)' },
  '4:5': { w: 4, h: 5, label: 'Feed retrato (4:5)' },
  '1:1': { w: 1, h: 1, label: 'Quadrado (1:1)' },
  '16:9': { w: 16, h: 9, label: 'Paisagem (16:9)' },
  '3:4': { w: 3, h: 4, label: 'Retrato clássico (3:4)' },
  '2:3': { w: 2, h: 3, label: 'Retrato foto (2:3)' },
  '4:3': { w: 4, h: 3, label: 'Paisagem clássica (4:3)' },
  '3:2': { w: 3, h: 2, label: 'Paisagem foto (3:2)' },
  '21:9': { w: 21, h: 9, label: 'Banner (21:9)' },
};

const LONG_SIDE = { '1K': 1024, '2K': 2048, '4K': 4096 };

/** Dimensões alvo (múltiplas de 16) para uma proporção e resolução. */
export function dimsFor(aspect, resolution = '2K') {
  const a = ASPECTS[aspect] || ASPECTS['9:16'];
  const long = LONG_SIDE[resolution] || 2048;
  const r16 = (n) => Math.max(16, Math.round(n / 16) * 16);
  return a.w >= a.h ? { width: r16(long), height: r16((long * a.h) / a.w) } : { width: r16((long * a.w) / a.h), height: r16(long) };
}

/** Recorta pelo centro até a proporção exata (usado quando o provedor só gera tamanhos fixos). */
export async function cropToAspect(buf, aspect) {
  const a = ASPECTS[aspect];
  if (!a) return buf;
  const img = sharp(buf);
  const { width, height } = await img.metadata();
  const target = a.w / a.h;
  const cur = width / height;
  if (Math.abs(cur - target) < 0.01) return buf;
  let w = width, h = height;
  if (cur > target) w = Math.round(height * target); else h = Math.round(width / target);
  return img.extract({ left: Math.floor((width - w) / 2), top: Math.floor((height - h) / 2), width: w, height: h }).png().toBuffer();
}

export function createImageStore(db, cfg) {
  const monthDir = (base) => {
    const d = path.join(base, new Date().toISOString().slice(0, 7));
    fs.mkdirSync(d, { recursive: true });
    return d;
  };

  async function makeThumb(buf, id) {
    const file = path.join(cfg.thumbsDir, `${id}.webp`);
    await sharp(buf).rotate().resize({ width: 480, height: 480, fit: 'inside' }).webp({ quality: 82 }).toFile(file);
    return path.relative(cfg.dataDir, file);
  }

  /** Salva uma referência enviada (roupa, modelo, ambiente...). */
  async function saveAsset(buf, { kind = 'referencia', name = '', mime } = {}) {
    const id = newId('a_');
    const meta = await sharp(buf).metadata();
    const ext = meta.format === 'jpeg' ? 'jpg' : (meta.format || 'png');
    const file = path.join(monthDir(cfg.uploadsDir), `${id}.${ext}`);
    // normaliza orientação EXIF de fotos de celular
    const out = await sharp(buf).rotate().toBuffer();
    fs.writeFileSync(file, out);
    const m2 = await sharp(out).metadata();
    await makeThumb(out, id);
    return db.insert('assets', {
      id, kind, file: path.relative(cfg.dataDir, file), mime: mime || `image/${meta.format}`,
      width: m2.width, height: m2.height, name, created_at: now(),
    });
  }

  function assetPath(id) {
    const a = db.get('SELECT * FROM assets WHERE id = ?', id);
    return a ? path.join(cfg.dataDir, a.file) : null;
  }
  function imagePath(id) {
    const i = db.get('SELECT file FROM images WHERE id = ?', id);
    return i ? path.join(cfg.dataDir, i.file) : null;
  }
  /** Lê uma referência que pode ser asset (a_...) ou imagem gerada (i_...). */
  function readRef(id) {
    const p = id.startsWith('i_') ? imagePath(id) : assetPath(id);
    if (!p || !fs.existsSync(p)) throw new Error(`Referência não encontrada: ${id}`);
    return fs.readFileSync(p);
  }

  /** Salva uma imagem gerada com todos os metadados para poder recuperar a configuração depois. */
  async function saveGenerated(buf, meta) {
    const id = newId('i_');
    const png = await sharp(buf).png().toBuffer();
    const { width, height } = await sharp(png).metadata();
    const file = path.join(monthDir(cfg.imagesDir), `${id}.png`);
    fs.writeFileSync(file, png);
    const thumb = await makeThumb(png, id);
    return db.insert('images', {
      id, file: path.relative(cfg.dataDir, file), thumb, width, height,
      folder_id: meta.folder_id || null, project_id: meta.project_id || null,
      batch_id: meta.batch_id || null, job_id: meta.job_id || null, parent_id: meta.parent_id || null,
      provider: meta.provider, model: meta.model, kind: meta.kind || 'geracao',
      prompt: meta.prompt, params: meta.params || {}, labels: meta.labels || {},
      review: 'pendente', favorite: 0, tags: meta.tags || [], note: '',
      cost: meta.cost ?? null, warnings: meta.warnings || [], created_at: now(),
    });
  }

  function removeImage(id) {
    const i = db.get('SELECT * FROM images WHERE id = ?', id);
    if (!i) return false;
    for (const f of [i.file, i.thumb]) { try { fs.unlinkSync(path.join(cfg.dataDir, f)); } catch { /* ok */ } }
    db.run('DELETE FROM images WHERE id = ?', id);
    return true;
  }

  return { saveAsset, saveGenerated, readRef, assetPath, imagePath, removeImage, makeThumb };
}

/**
 * Máscara do usuário (branco = área a editar) -> formato OpenAI (PNG com alfa: transparente = editar).
 */
export async function maskToOpenAIAlpha(maskBuf, width, height) {
  const gray = await sharp(maskBuf).resize(width, height, { fit: 'fill' }).greyscale().raw().toBuffer();
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4 + 3] = gray[i] > 127 ? 0 : 255;
  }
  return sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/**
 * Edição localizada para qualquer provedor: aplica o resultado gerado SOMENTE dentro da máscara,
 * com borda suavizada, preservando 100% dos pixels fora da área selecionada.
 */
export async function compositeWithMask(originalBuf, editedBuf, maskBuf, feather = 6) {
  const { width, height } = await sharp(originalBuf).metadata();
  const edited = await sharp(editedBuf).resize(width, height, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const alpha = await sharp(maskBuf).resize(width, height, { fit: 'fill' }).greyscale().blur(feather > 0 ? feather : undefined).raw().toBuffer();
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = edited[i * 3]; rgba[i * 4 + 1] = edited[i * 3 + 1]; rgba[i * 4 + 2] = edited[i * 3 + 2];
    rgba[i * 4 + 3] = alpha[i];
  }
  const overlay = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return sharp(originalBuf).removeAlpha().composite([{ input: overlay }]).png().toBuffer();
}

/** Ampliação local (Lanczos + nitidez leve). Não inventa detalhes; para super-resolução real use um provedor. */
export async function localUpscale(buf, factor = 2) {
  const { width, height } = await sharp(buf).metadata();
  return sharp(buf).resize(Math.round(width * factor), Math.round(height * factor), { kernel: 'lanczos3' })
    .sharpen({ sigma: 0.6 }).png().toBuffer();
}
