// ZIP organizado por produto/cor/ambiente/ângulo e backup completo do app.
import { ZipArchive } from 'archiver';
import AdmZip from 'adm-zip';
import fs from 'node:fs';
import path from 'node:path';

const slug = (s) => String(s ?? 'sem-nome').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'item';

export function zipPathFor(img, i) {
  const l = img.labels || {};
  const parts = [l.produto, l.cor, l.ambiente, l.angulo].map(slug);
  const leaf = [slug(l.pose), slug(l.modelo), l.variacao ? `v${l.variacao}` : null, img.id.slice(-6)].filter(Boolean).join('_');
  const ext = path.extname(img.file || '.png') || '.png';
  const base = img.id.startsWith('v_') ? 'videos' : 'imagens';
  return l.produto ? `${parts.join('/')}/${leaf}${ext}` : `${base}/${String(i + 1).padStart(4, '0')}_${img.id}${ext}`;
}

export function streamImagesZip(res, images, cfg, filename = 'atelie-lumi.zip') {
  res.setHeader('content-type', 'application/zip');
  res.setHeader('content-disposition', `attachment; filename="${filename}"`);
  const zip = new ZipArchive({ zlib: { level: 1 } });
  zip.on('error', (e) => res.destroy(e));
  zip.pipe(res);
  const used = new Set();
  images.forEach((img, i) => {
    const file = path.join(cfg.dataDir, img.file);
    if (!fs.existsSync(file)) return;
    let name = zipPathFor(img, i);
    while (used.has(name)) name = name.replace(/(\.\w+)$/, '_1$1');
    used.add(name);
    zip.file(file, { name });
  });
  zip.append(JSON.stringify(images.map((i) => ({ id: i.id, labels: i.labels, prompt: i.prompt, params: i.params, review: i.review, provider: i.provider, model: i.model })), null, 2), { name: 'metadados.json' });
  return zip.finalize();
}

const TABLES = ['items', 'folders', 'assets', 'images', 'videos', 'batches', 'jobs'];

export function buildBackupJson(db, settings) {
  const out = { app: 'atelie-lumi', version: 1, exported_at: new Date().toISOString(), settings: settings.get() };
  for (const t of TABLES) out[t] = db.all(`SELECT * FROM ${t}`);
  return out;
}

export function streamBackupZip(res, db, settings, cfg, { withFiles = true } = {}) {
  const data = buildBackupJson(db, settings);
  res.setHeader('content-type', 'application/zip');
  res.setHeader('content-disposition', `attachment; filename="backup-atelie-lumi-${data.exported_at.slice(0, 10)}.zip"`);
  const zip = new ZipArchive({ zlib: { level: 1 } });
  zip.on('error', (e) => res.destroy(e));
  zip.pipe(res);
  zip.append(JSON.stringify(data, null, 2), { name: 'backup.json' });
  if (withFiles) for (const d of ['images', 'uploads', 'thumbs', 'videos']) {
    const dir = path.join(cfg.dataDir, d);
    if (fs.existsSync(dir)) zip.directory(dir, d);
  }
  return zip.finalize();
}

/** Importa backup (.zip ou .json). Mescla sem apagar nada: itens com o mesmo id são mantidos. */
export function importBackup(buf, db, settings, cfg, { replaceSettings = false } = {}) {
  let data;
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  if (isZip) {
    const zip = new AdmZip(buf);
    const entry = zip.getEntry('backup.json');
    if (!entry) throw new Error('backup.json não encontrado no ZIP.');
    data = JSON.parse(entry.getData().toString('utf8'));
    for (const e of zip.getEntries()) {
      if (e.isDirectory || e.entryName === 'backup.json') continue;
      const target = path.resolve(cfg.dataDir, e.entryName);
      if (!target.startsWith(path.resolve(cfg.dataDir) + path.sep)) continue; // proteção contra zip-slip
      if (!/^(images|uploads|thumbs|videos)\//.test(e.entryName)) continue;
      if (fs.existsSync(target)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, e.getData());
    }
  } else {
    data = JSON.parse(buf.toString('utf8'));
  }
  if (data.app !== 'atelie-lumi') throw new Error('Arquivo não é um backup do Ateliê Lumi.');
  const counts = {};
  db.tx(() => {
    for (const t of TABLES) {
      counts[t] = 0;
      for (const row of data[t] || []) {
        if (db.get(`SELECT id FROM ${t} WHERE id = ?`, row.id)) continue;
        const r = { ...row };
        for (const k of ['favorite', 'builtin']) if (k in r) r[k] = r[k] ? 1 : 0;
        db.insert(t, r);
        counts[t]++;
      }
    }
  });
  if (replaceSettings && data.settings) settings.set(data.settings);
  return counts;
}
