import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(overrides = {}) {
  const dataDir = path.resolve(root, overrides.dataDir || process.env.DATA_DIR || './data');
  const cfg = {
    root,
    port: Number(overrides.port ?? process.env.PORT ?? 3333),
    dataDir,
    imagesDir: path.join(dataDir, 'images'),
    thumbsDir: path.join(dataDir, 'thumbs'),
    uploadsDir: path.join(dataDir, 'uploads'),
    videosDir: path.join(dataDir, 'videos'),
    appToken: overrides.appToken ?? process.env.APP_TOKEN ?? '',
    envKeys: {
      gemini: process.env.GEMINI_API_KEY || '',
      openai: process.env.OPENAI_API_KEY || '',
      flux: process.env.BFL_API_KEY || '',
      vertex: process.env.VERTEX_API_KEY || '',
    },
    autostartQueue: overrides.autostartQueue ?? true,
  };
  for (const d of [cfg.dataDir, cfg.imagesDir, cfg.thumbsDir, cfg.uploadsDir, cfg.videosDir]) fs.mkdirSync(d, { recursive: true });
  return cfg;
}
