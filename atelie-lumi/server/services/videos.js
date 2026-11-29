// VÍDEO a partir de uma foto aprovada: a foto vira o primeiro quadro e a modelo se movimenta
// mostrando a peça, sem a roupa "derreter" ou mudar.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { newId, now } from '../db.js';
import { getVideoProvider } from '../providers/video.js';
import { estimateVideoCost } from '../providers/pricing.js';

const m = (id, label, en) => ({ id, label, en });
export const MOVEMENTS = [
  m('girar', 'Girar devagar (360°)', 'slowly turns around in place a full 360 degrees to show the fit of the garment from every side, then faces the camera again'),
  m('maos_tecido', 'Mãos deslizando no tecido', 'gently glides her hands over the fabric to show its texture and softness, the fabric reacting naturally to her touch'),
  m('caminhar', 'Caminhar até a câmera', 'walks naturally and calmly toward the camera with relaxed confidence, the fabric moving with each step'),
  m('espelho', 'Ajeitando no espelho', 'looks at herself in the mirror, adjusts the garment lightly and smiles softly'),
  m('costas', 'Virar de costas e voltar', 'turns around to show the back of the garment, pauses briefly, then turns back to face the camera'),
  m('ajustar', 'Ajustar cintura / alisar', 'adjusts the waistband and smooths the fabric with her hands, showing the fit'),
  m('sentar', 'Sentar mostrando o caimento', 'sits down gently showing how the fabric drapes and stretches, then relaxes'),
  m('detalhe', 'Aproximação nos detalhes', 'stays still while the camera slowly pushes in to a close-up of the fabric details and finishing'),
  m('brisa', 'Brisa suave no tecido', 'stands still while a light breeze moves the fabric softly'),
  m('pose_troca', 'Troca de poses', 'changes between three natural relaxed fashion poses, smooth and unhurried'),
];
export const CAMERAS = [
  m('fixa', 'Câmera fixa (tripé)', 'static camera on a tripod'),
  m('iphone', 'Na mão, estilo iPhone', 'handheld smartphone footage with very subtle natural movement, authentic UGC feel'),
  m('aproximar', 'Aproximação lenta', 'slow smooth push-in'),
  m('orbita', 'Órbita suave', 'slow gentle orbit around the model'),
];

export const VIDEO_FIDELITY = 'The garment must remain EXACTLY identical to the first frame for the entire video: same color, cut, length, fabric, print and every detail. No morphing, no new pockets, buttons, zippers or seams, no change of clothes. Same woman throughout (consistent face and body), realistic natural body movement, correct anatomy and hands. Soft natural daylight, light and airy look, true-to-life colors, realistic skin texture.';
export const VIDEO_NEGATIVE = 'morphing clothes, garment changing color or shape, extra pockets, extra buttons, distorted hands, extra fingers, warped face, flicker, jitter, text, captions, watermark, logos, oversaturated colors, dark lighting, cartoon, 3D render';

export function buildVideoPrompt(p = {}) {
  const mv = MOVEMENTS.find((x) => x.id === p.movement) || MOVEMENTS[0];
  const cam = CAMERAS.find((x) => x.id === p.camera) || CAMERAS[1];
  const parts = [
    `Fashion try-on video for TikTok Shop, starting exactly from the provided photo. The adult model ${mv.en}.`,
    `Camera: ${cam.en}.`,
    p.userPrompt ? `Additional direction: ${p.userPrompt}` : '',
    p.speech ? `She speaks naturally in Brazilian Portuguese, friendly and warm, saying: "${p.speech.replace(/"/g, "'")}"` : (p.audio ? 'Ambient room sound only, no speech, no music.' : ''),
    VIDEO_FIDELITY,
  ];
  return parts.filter(Boolean).join('\n');
}

const PIXELS = { '9:16': [720, 1280], '16:9': [1280, 720] };

export function createVideoService({ db, store, settings, cfg }) {
  function preview(p = {}) {
    const prov = getVideoProvider(p.provider || 'veo');
    const model = p.model_id || (prov.id === 'veo' ? settings.get().defaultVideoModel : prov.models[0].id);
    const usd = estimateVideoCost({ model, duration: Number(p.duration) || 8, audio: p.audio !== false });
    return { prompt: buildVideoPrompt(p), provider: prov.id, model, cost: usd == null ? null : { usd, brl: Math.round(usd * settings.get().usdToBrl * 100) / 100 } };
  }

  async function run(job, { signal } = {}) {
    const p = job.params;
    const prov = getVideoProvider(p.provider || 'veo');
    const model = p.model_id || (prov.id === 'veo' ? settings.get().defaultVideoModel : prov.models[0].id);
    const aspect = prov.aspects.includes(p.aspect) ? p.aspect : '9:16';
    const duration = prov.durations.includes(Number(p.duration)) ? Number(p.duration) : 8;
    const resolution = prov.resolutions.includes(p.resolution) ? p.resolution : prov.resolutions[0];
    const src = store.readRef(p.sourceImageId);
    // primeiro quadro no formato exato do vídeo (recorte central, sem distorcer)
    const [w, h] = PIXELS[aspect];
    const image = await sharp(src).resize(w, h, { fit: 'cover', position: 'attention' }).png().toBuffer();
    const prompt = p.promptOverride || buildVideoPrompt(p);
    const warnings = [];
    if (aspect === '9:16') {
      const meta = await sharp(src).metadata();
      if (meta.width / meta.height > 0.7) warnings.push('A foto não é vertical: as bordas foram cortadas para virar 9:16.');
    }
    const key = prov.keyFrom ? settings.getKey(prov.keyFrom) : '';
    const result = await prov.run({ key, model, prompt, negativePrompt: VIDEO_NEGATIVE, image, aspect, duration, resolution, audio: p.audio !== false, seed: p.seed, signal, params: p });

    const id = newId('v_');
    const dir = path.join(cfg.videosDir, new Date().toISOString().slice(0, 7));
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${id}.mp4`);
    fs.writeFileSync(file, result.video);
    const src0 = p.sourceImageId.startsWith('i_') ? db.get('SELECT * FROM images WHERE id = ?', p.sourceImageId) : null;
    const usd = estimateVideoCost({ model, duration, audio: p.audio !== false });
    db.insert('videos', {
      id, file: path.relative(cfg.dataDir, file), poster: p.sourceImageId, source_image_id: p.sourceImageId,
      folder_id: p.folder_id ?? src0?.folder_id ?? null, batch_id: job.batch_id, job_id: job.id,
      provider: prov.id, model, prompt, params: p, labels: job.labels || {}, duration, aspect,
      review: 'pendente', favorite: 0, note: '', cost: usd, warnings, created_at: now(),
    });
    return { imageIds: [], videoIds: [id], cost: usd, warnings };
  }

  function remove(id) {
    const v = db.get('SELECT * FROM videos WHERE id = ?', id);
    if (!v) return false;
    try { fs.unlinkSync(path.join(cfg.dataDir, v.file)); } catch { /* ok */ }
    db.run('DELETE FROM videos WHERE id = ?', id);
    return true;
  }

  return { run, preview, remove };
}
