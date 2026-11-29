// Monta o servidor HTTP: API interna (/api) + interface web (public/).
import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadConfig } from './config.js';
import { openDb, newId, now } from './db.js';
import { createSettings, KEY_PROVIDERS } from './services/settings.js';
import { createImageStore, ASPECTS } from './services/images.js';
import { createGenerator } from './services/generate.js';
import { createQueue } from './services/queue.js';
import { createLibrary } from './services/library.js';
import { planCombinations } from './services/planner.js';
import { streamImagesZip, streamBackupZip, importBackup } from './services/exporter.js';
import { providerCatalog } from './providers/index.js';
import { PRICING } from './providers/pricing.js';
import { MODEL_OPTIONS, PHOTO_STYLES, QUALITY, RESOLUTIONS, ENV_CUSTOM_FIELDS } from './prompt/options.js';
import { ENV_CATEGORIES, randomEnvironment } from './prompt/environments.js';
import { EDIT_TOOLS, REF_ROLES } from './prompt/builder.js';
import { createVideoService, MOVEMENTS, CAMERAS } from './services/videos.js';
import { createCopyService, TONES } from './services/copy.js';
import { extractPalette, NAMED_COLORS } from './services/palette.js';
import { localAvailable } from './services/background.js';
import { VIDEO_PROVIDERS } from './providers/video.js';
import { VIDEO_PRICING } from './providers/pricing.js';

export function createApp(overrides = {}) {
  const cfg = loadConfig(overrides);
  const db = openDb(cfg.dataDir);
  const settings = createSettings(db, cfg);
  const store = createImageStore(db, cfg);
  const library = createLibrary(db);
  library.seed();
  const videos = createVideoService({ db, store, settings, cfg });
  const copy = createCopyService({ store, settings });
  const generator = createGenerator({ db, store, settings, videos });
  const queue = createQueue({ db, generator, settings, autostart: cfg.autostartQueue });

  const app = express();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 30 } });
  app.disable('x-powered-by');
  app.use(express.json({ limit: '30mb' }));

  // ---- Autenticação opcional (APP_TOKEN) ----
  app.use('/api', (req, res, next) => {
    if (!cfg.appToken || req.path === '/health') return next();
    const h = req.get('authorization')?.replace(/^Bearer\s+/i, '') || req.get('x-app-token') || req.query.token;
    const ok = h && h.length === cfg.appToken.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(cfg.appToken));
    if (!ok) return res.status(401).json({ error: 'Token inválido ou ausente.' });
    next();
  });

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const notFound = (res, what = 'Item') => res.status(404).json({ error: `${what} não encontrado.` });

  // ---- Metadados / configurações ----
  app.get('/api/health', (req, res) => res.json({ ok: true, app: 'atelie-lumi', queue: queue.stats(), auth: !!cfg.appToken }));
  app.get('/api/meta', (req, res) => res.json({
    options: MODEL_OPTIONS, photoStyles: PHOTO_STYLES, quality: QUALITY, resolutions: RESOLUTIONS,
    aspects: ASPECTS, envCategories: ENV_CATEGORIES, envCustomFields: ENV_CUSTOM_FIELDS,
    editTools: Object.fromEntries(Object.entries(EDIT_TOOLS).map(([k, v]) => [k, { label: v.label }])),
    refRoles: Object.fromEntries(Object.entries(REF_ROLES).map(([k, v]) => [k, v.label])),
    providers: providerCatalog(settings.keyStatus()), pricing: PRICING,
    videoProviders: Object.values(VIDEO_PROVIDERS).map((p) => ({ id: p.id, label: p.label, models: p.models, durations: p.durations, resolutions: p.resolutions, aspects: p.aspects, configured: !p.keyFrom || !!settings.keyStatus()[p.keyFrom]?.configured })),
    videoPricing: VIDEO_PRICING, movements: MOVEMENTS.map(({ id, label }) => ({ id, label })), cameras: CAMERAS.map(({ id, label }) => ({ id, label })),
    tones: TONES, namedColors: NAMED_COLORS.map(([name, hex]) => ({ name, hex })),
  }));
  app.get('/api/capabilities', wrap(async (req, res) => res.json({ localBackgroundRemoval: await localAvailable() })));
  app.get('/api/settings', (req, res) => res.json({ settings: settings.get(), keys: settings.keyStatus() }));
  app.put('/api/settings', (req, res) => res.json({ settings: settings.set(req.body || {}), keys: settings.keyStatus() }));
  app.put('/api/settings/keys', (req, res) => {
    const { provider, key } = req.body || {};
    if (!KEY_PROVIDERS.includes(provider)) return res.status(400).json({ error: 'Provedor inválido.' });
    settings.setKey(provider, key);
    res.json({ keys: settings.keyStatus() });
  });

  // ---- Referências enviadas ----
  app.post('/api/assets', upload.array('files'), wrap(async (req, res) => {
    const out = [];
    for (const f of req.files || []) out.push(await store.saveAsset(f.buffer, { kind: req.body.kind || 'referencia', name: f.originalname, mime: f.mimetype }));
    if (req.body?.dataUrl) {
      const b64 = String(req.body.dataUrl).split(',')[1] || '';
      out.push(await store.saveAsset(Buffer.from(b64, 'base64'), { kind: req.body.kind || 'mascara', name: 'desenho.png' }));
    }
    if (!out.length) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    res.status(201).json({ assets: out });
  }));
  const sendFile = (res, rel) => {
    if (!rel) return notFound(res, 'Arquivo');
    const p = path.join(cfg.dataDir, rel);
    if (!fs.existsSync(p)) return notFound(res, 'Arquivo');
    res.setHeader('cache-control', 'private, max-age=31536000, immutable');
    res.sendFile(p);
  };
  app.get('/api/assets/:id/file', (req, res) => sendFile(res, db.get('SELECT file FROM assets WHERE id = ?', req.params.id)?.file));
  app.get('/api/assets/:id/thumb', (req, res) => sendFile(res, `thumbs/${req.params.id.replace(/[^\w]/g, '')}.webp`));

  // ---- Biblioteca ----
  app.get('/api/items', (req, res) => res.json({ items: library.list(req.query) }));
  app.post('/api/items', (req, res) => res.status(201).json({ item: library.create(req.body || {}) }));
  app.get('/api/items/:id', (req, res) => { const it = library.get(req.params.id); it ? res.json({ item: it }) : notFound(res); });
  app.put('/api/items/:id', (req, res) => { const it = library.update(req.params.id, req.body || {}); it ? res.json({ item: it }) : notFound(res); });
  app.delete('/api/items/:id', (req, res) => (library.remove(req.params.id) ? res.json({ ok: true }) : notFound(res)));
  app.post('/api/items/:id/duplicate', (req, res) => { const it = library.duplicate(req.params.id); it ? res.status(201).json({ item: it }) : notFound(res); });
  app.post('/api/environments/random', (req, res) => {
    const n = Math.min(12, Math.max(1, Number(req.body?.count) || 1));
    res.json({ environments: Array.from({ length: n }, () => randomEnvironment(Math.random, req.body?.category)) });
  });

  // ---- Pastas ----
  app.get('/api/folders', (req, res) => res.json({
    folders: db.all('SELECT f.*, (SELECT COUNT(*) FROM images i WHERE i.folder_id = f.id) AS count FROM folders f ORDER BY name'),
    unfiled: db.get('SELECT COUNT(*) n FROM images WHERE folder_id IS NULL').n,
  }));
  app.post('/api/folders', (req, res) => res.status(201).json({ folder: db.insert('folders', { id: newId('f_'), name: req.body?.name || 'Nova pasta', color: req.body?.color || '#F7C6D9', created_at: now() }) }));
  app.put('/api/folders/:id', (req, res) => {
    const patch = {};
    for (const k of ['name', 'color']) if (req.body?.[k] != null) patch[k] = req.body[k];
    db.update('folders', req.params.id, patch);
    res.json({ folder: db.get('SELECT * FROM folders WHERE id = ?', req.params.id) });
  });
  app.delete('/api/folders/:id', (req, res) => {
    db.run('UPDATE images SET folder_id = NULL WHERE folder_id = ?', req.params.id);
    db.run('DELETE FROM folders WHERE id = ?', req.params.id);
    res.json({ ok: true });
  });

  // ---- Galeria ----
  function queryImages(q) {
    const where = [];
    const args = [];
    if (q.folder === 'none') where.push('folder_id IS NULL');
    else if (q.folder) { where.push('folder_id = ?'); args.push(q.folder); }
    for (const [k, col] of [['batch', 'batch_id'], ['project', 'project_id'], ['review', 'review'], ['provider', 'provider'], ['kind', 'kind']]) {
      if (q[k]) { where.push(`${col} = ?`); args.push(q[k]); }
    }
    if (q.favorite === '1') where.push('favorite = 1');
    if (q.q) { where.push('(prompt LIKE ? OR labels LIKE ? OR tags LIKE ? OR note LIKE ?)'); args.push(...Array(4).fill(`%${q.q}%`)); }
    if (q.ids) { const ids = String(q.ids).split(',').filter(Boolean); where.push(`id IN (${ids.map(() => '?').join(',') || "''"})`); args.push(...ids); }
    const sql = `FROM images ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
    return { sql, args };
  }
  app.get('/api/images', (req, res) => {
    const { sql, args } = queryImages(req.query);
    const limit = Math.min(500, Number(req.query.limit) || 60);
    const offset = Number(req.query.offset) || 0;
    const order = req.query.order === 'asc' ? 'ASC' : 'DESC';
    res.json({ total: db.get(`SELECT COUNT(*) n ${sql}`, ...args).n, images: db.all(`SELECT * ${sql} ORDER BY created_at ${order} LIMIT ? OFFSET ?`, ...args, limit, offset) });
  });
  app.get('/api/images/zip', (req, res, next) => {
    const { sql, args } = queryImages(req.query);
    const images = db.all(`SELECT * ${sql} ORDER BY created_at`, ...args);
    streamImagesZip(res, images, cfg, 'imagens-atelie-lumi.zip').catch(next);
  });
  app.get('/api/images/:id', (req, res) => { const i = db.get('SELECT * FROM images WHERE id = ?', req.params.id); i ? res.json({ image: i }) : notFound(res, 'Imagem'); });
  app.get('/api/images/:id/file', (req, res) => {
    const i = db.get('SELECT file FROM images WHERE id = ?', req.params.id);
    if (req.query.download && i) res.setHeader('content-disposition', `attachment; filename="${req.params.id}.png"`);
    sendFile(res, i?.file);
  });
  app.get('/api/images/:id/thumb', (req, res) => sendFile(res, db.get('SELECT thumb FROM images WHERE id = ?', req.params.id)?.thumb));
  app.patch('/api/images/:id', (req, res) => {
    const patch = {};
    for (const k of ['folder_id', 'review', 'note', 'tags', 'favorite']) if (k in (req.body || {})) patch[k] = req.body[k];
    if (patch.review && !['pendente', 'aprovada', 'rejeitada'].includes(patch.review)) return res.status(400).json({ error: 'Revisão deve ser pendente, aprovada ou rejeitada.' });
    db.update('images', req.params.id, patch);
    res.json({ image: db.get('SELECT * FROM images WHERE id = ?', req.params.id) });
  });
  app.delete('/api/images/:id', (req, res) => (store.removeImage(req.params.id) ? res.json({ ok: true }) : notFound(res, 'Imagem')));
  app.post('/api/images/bulk', (req, res) => {
    const { ids = [], action, value } = req.body || {};
    let n = 0;
    for (const id of ids) {
      if (action === 'delete') n += store.removeImage(id) ? 1 : 0;
      else if (action === 'move') { db.update('images', id, { folder_id: value || null }); n++; }
      else if (action === 'review') { db.update('images', id, { review: value }); n++; }
      else if (action === 'favorite') { db.update('images', id, { favorite: value ? 1 : 0 }); n++; }
    }
    res.json({ ok: true, affected: n });
  });
  // Comparação produto original × imagem gerada
  app.get('/api/images/:id/compare', (req, res) => {
    const img = db.get('SELECT * FROM images WHERE id = ?', req.params.id);
    if (!img) return notFound(res, 'Imagem');
    const p = generator.resolveParams(img.params || {});
    const refs = Object.entries(p.refs || {}).filter(([k]) => k.startsWith('roupa') || k === 'produto')
      .flatMap(([role, ids]) => ids.map((id) => ({ id, role, label: REF_ROLES[role]?.label || role })));
    res.json({ image: img, originals: refs, parent: img.parent_id || null });
  });

  // ---- Geração / edição ----
  app.post('/api/preview', (req, res) => res.json(generator.preview(req.body?.params || req.body || {})));

  const maybeWait = async (req, batch) => (req.query.wait || req.body?.wait ? queue.waitBatch(batch.id, Number(req.query.timeout || 300) * 1000) : batch);

  app.post('/api/generate', wrap(async (req, res) => {
    const params = { ...(req.body?.params || {}), type: 'generate' };
    const n = Math.max(1, Math.min(10, Number(req.body?.variations) || 1));
    const jobs = Array.from({ length: n }, (_, v) => ({
      params: Number.isInteger(params.seed) ? { ...params, seed: params.seed + v } : params,
      labels: { variacao: v + 1, ...(req.body?.labels || {}) },
    }));
    const batch = queue.createBatch({ name: req.body?.name || 'Geração avulsa', folder_id: params.folder_id, project_id: params.project_id, config: { kind: 'avulsa', params, variations: n }, jobs });
    res.status(202).json({ batch: await maybeWait(req, batch) });
  }));

  app.post('/api/edit', wrap(async (req, res) => {
    const params = { ...(req.body?.params || {}), type: 'edit' };
    if (!params.sourceImageId) return res.status(400).json({ error: 'Informe sourceImageId (imagem a editar).' });
    if (!params.tool) params.tool = 'livre';
    const src = params.sourceImageId.startsWith('i_') ? db.get('SELECT * FROM images WHERE id = ?', params.sourceImageId) : null;
    if (src && params.folder_id === undefined) params.folder_id = src.folder_id;
    const n = Math.max(1, Math.min(6, Number(req.body?.variations) || 1));
    const labels = { ...(src?.labels || {}), edicao: EDIT_TOOLS[params.tool]?.label || params.tool };
    const batch = queue.createBatch({ name: `Edição · ${labels.edicao}`, folder_id: params.folder_id, config: { kind: 'edicao', params }, jobs: Array.from({ length: n }, (_, v) => ({ params, labels: { ...labels, variacao: v + 1 } })) });
    res.status(202).json({ batch: await maybeWait(req, batch) });
  }));

  // Atalho: gerar as 3 vistas (frente, costas, lateral) da mesma imagem
  app.post('/api/edit/angles', wrap(async (req, res) => {
    const base = { ...(req.body?.params || {}), type: 'edit', tool: 'angulo' };
    if (!base.sourceImageId) return res.status(400).json({ error: 'Informe sourceImageId.' });
    const views = req.body?.views?.length ? req.body.views : ['frente', 'costas', 'lateral'];
    const src = db.get('SELECT * FROM images WHERE id = ?', base.sourceImageId);
    const batch = queue.createBatch({
      name: 'Vistas frente/costas/lateral', folder_id: src?.folder_id, config: { kind: 'vistas', base },
      jobs: views.map((view) => ({ params: { ...base, toolOptions: { ...(base.toolOptions || {}), view } }, labels: { ...(src?.labels || {}), angulo: view } })),
    });
    res.status(202).json({ batch: await maybeWait(req, batch) });
  }));

  // ---- Central de produção em lote ----
  app.post('/api/batches/plan', (req, res) => {
    const jobs = planCombinations(req.body?.plan || {}, db);
    const first = jobs[0] ? generator.preview(jobs[0].params) : null;
    const unit = first?.cost?.usd ?? null;
    res.json({ total: jobs.length, combinations: jobs.map((j) => ({ labels: j.labels, warnings: j.warnings })), estimatedCost: unit == null ? null : { usd: +(unit * jobs.length).toFixed(4), brl: +(unit * jobs.length * settings.get().usdToBrl).toFixed(2) }, samplePrompt: first?.prompt });
  });
  app.post('/api/batches', wrap(async (req, res) => {
    const plan = req.body?.plan || {};
    const jobs = planCombinations(plan, db);
    if (jobs.length > 1000) return res.status(400).json({ error: 'Máximo de 1000 combinações por lote.' });
    const batch = queue.createBatch({ name: req.body?.name || plan.product?.name || 'Lote', project_id: plan.project_id, folder_id: plan.folder_id, config: { kind: 'lote', plan }, jobs });
    res.status(202).json({ batch: await maybeWait(req, batch) });
  }));
  app.get('/api/batches', (req, res) => res.json({ batches: queue.listBatches(Number(req.query.limit) || 50) }));
  app.get('/api/batches/:id', (req, res) => { const b = queue.getBatch(req.params.id); b ? res.json({ batch: b }) : notFound(res, 'Lote'); });
  app.post('/api/batches/:id/cancel', (req, res) => res.json({ batch: queue.cancelBatch(req.params.id) }));
  app.post('/api/batches/:id/retry', (req, res) => res.json({ batch: queue.retryBatch(req.params.id) }));
  app.get('/api/batches/:id/zip', (req, res, next) => {
    const extra = req.query.approved ? " AND review = 'aprovada'" : req.query.exclude_rejected ? " AND review != 'rejeitada'" : '';
    const images = [...db.all(`SELECT * FROM images WHERE batch_id = ?${extra} ORDER BY created_at`, req.params.id), ...db.all(`SELECT * FROM videos WHERE batch_id = ?${extra} ORDER BY created_at`, req.params.id)];
    const b = db.get('SELECT name FROM batches WHERE id = ?', req.params.id);
    const fname = `${(b?.name || 'lote').normalize('NFD').replace(/[^\w]+/g, '-')}.zip`;
    streamImagesZip(res, images, cfg, fname).catch(next);
  });
  app.get('/api/jobs/:id', (req, res) => { const j = queue.getJob(req.params.id); j ? res.json({ job: j }) : notFound(res, 'Tarefa'); });
  app.post('/api/jobs/:id/cancel', (req, res) => res.json({ job: queue.cancelJob(req.params.id) }));
  app.post('/api/jobs/:id/retry', (req, res) => res.json({ job: queue.retryJob(req.params.id) }));

  // Eventos ao vivo (Server-Sent Events) para a interface e automações
  app.get('/api/events', (req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write('retry: 3000\n\n');
    const off = queue.onEvent((ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`));
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => { off(); clearInterval(ping); });
  });


  // ---- Vídeos (a partir de fotos) ----
  app.post('/api/videos/preview', (req, res) => res.json(videos.preview(req.body?.params || {})));
  app.post('/api/videos', wrap(async (req, res) => {
    const base = { ...(req.body?.params || {}), type: 'video' };
    const ids = req.body?.imageIds?.length ? req.body.imageIds : base.sourceImageId ? [base.sourceImageId] : [];
    if (!ids.length) return res.status(400).json({ error: 'Escolha pelo menos uma imagem para virar vídeo.' });
    if (ids.length > 200) return res.status(400).json({ error: 'Máximo de 200 vídeos por vez.' });
    base.provider ||= 'veo';
    const n = Math.max(1, Math.min(4, Number(req.body?.variations) || 1));
    const jobs = [];
    for (const id of ids) {
      const src = id.startsWith('i_') ? db.get('SELECT labels, folder_id FROM images WHERE id = ?', id) : null;
      for (let v = 0; v < n; v++) jobs.push({ params: { ...base, sourceImageId: id, folder_id: base.folder_id ?? src?.folder_id ?? null }, labels: { ...(src?.labels || {}), video: v + 1 } });
    }
    const batch = queue.createBatch({ name: req.body?.name || `Vídeos (${jobs.length})`, folder_id: base.folder_id, config: { kind: 'video', params: base, imageIds: ids }, jobs });
    res.status(202).json({ batch: await maybeWait(req, batch) });
  }));
  function queryVideos(q) {
    const where = []; const args = [];
    if (q.folder === 'none') where.push('folder_id IS NULL');
    else if (q.folder) { where.push('folder_id = ?'); args.push(q.folder); }
    for (const [k, col] of [['batch', 'batch_id'], ['review', 'review'], ['source', 'source_image_id']]) if (q[k]) { where.push(`${col} = ?`); args.push(q[k]); }
    if (q.favorite === '1') where.push('favorite = 1');
    if (q.q) { where.push('(prompt LIKE ? OR labels LIKE ? OR note LIKE ?)'); args.push(...Array(3).fill(`%${q.q}%`)); }
    if (q.ids) { const ids = String(q.ids).split(',').filter(Boolean); where.push(`id IN (${ids.map(() => '?').join(',') || "''"})`); args.push(...ids); }
    return { sql: `FROM videos ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`, args };
  }
  app.get('/api/videos', (req, res) => {
    const { sql, args } = queryVideos(req.query);
    const limit = Math.min(300, Number(req.query.limit) || 60);
    res.json({ total: db.get(`SELECT COUNT(*) n ${sql}`, ...args).n, videos: db.all(`SELECT * ${sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`, ...args, limit, Number(req.query.offset) || 0) });
  });
  app.get('/api/videos/zip', (req, res, next) => {
    const { sql, args } = queryVideos(req.query);
    streamImagesZip(res, db.all(`SELECT * ${sql} ORDER BY created_at`, ...args), cfg, 'videos-atelie-lumi.zip').catch(next);
  });
  app.get('/api/videos/:id', (req, res) => { const v = db.get('SELECT * FROM videos WHERE id = ?', req.params.id); v ? res.json({ video: v }) : notFound(res, 'Vídeo'); });
  app.get('/api/videos/:id/file', (req, res) => {
    const v = db.get('SELECT file FROM videos WHERE id = ?', req.params.id);
    if (req.query.download && v) res.setHeader('content-disposition', `attachment; filename="${req.params.id}.mp4"`);
    sendFile(res, v?.file);
  });
  app.patch('/api/videos/:id', (req, res) => {
    const patch = {};
    for (const k of ['folder_id', 'review', 'note', 'favorite']) if (k in (req.body || {})) patch[k] = req.body[k];
    db.update('videos', req.params.id, patch);
    res.json({ video: db.get('SELECT * FROM videos WHERE id = ?', req.params.id) });
  });
  app.delete('/api/videos/:id', (req, res) => (videos.remove(req.params.id) ? res.json({ ok: true }) : notFound(res, 'Vídeo')));

  // ---- Textos para TikTok Shop ----
  app.post('/api/copy', wrap(async (req, res) => {
    const o = req.body || {};
    const { provider, texts } = await copy.generate(o);
    const item = library.create({ type: 'texto', name: texts.titulo || o.productName || 'Textos', data: { imageId: o.imageId || null, input: { productName: o.productName, color: o.color, notes: o.notes, sizes: o.sizes, price: o.price, tone: o.tone }, provider, texts } });
    res.status(201).json({ item });
  }));
  app.get('/api/copy', (req, res) => {
    const items = library.list({ type: 'texto' }).filter((i) => !req.query.imageId || i.data?.imageId === req.query.imageId);
    res.json({ items });
  });

  // ---- Paleta de cores da peça ----
  app.post('/api/palette', wrap(async (req, res) => {
    const id = req.body?.imageId || req.body?.assetId;
    if (!id) return res.status(400).json({ error: 'Informe imageId ou assetId.' });
    res.json({ colors: await extractPalette(store.readRef(id), { count: Math.min(8, Number(req.body?.count) || 4) }) });
  }));

  // ---- Backup ----
  app.get('/api/backup/export', (req, res, next) => streamBackupZip(res, db, settings, cfg, { withFiles: req.query.files !== '0' }).catch(next));
  app.post('/api/backup/import', upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Envie o arquivo de backup (.zip ou .json).' });
    res.json({ imported: importBackup(req.file.buffer, db, settings, cfg, { replaceSettings: req.body?.replaceSettings === '1' }) });
  });

  app.get('/api/docs', (req, res) => res.type('text/markdown; charset=utf-8').sendFile(path.join(cfg.root, 'docs', 'API.md')));

  // ---- Interface ----
  app.use(express.static(path.join(cfg.root, 'public'), { extensions: ['html'] }));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(cfg.root, 'public', 'index.html')));

  app.use((err, req, res, next) => {
    if (res.headersSent) return res.end();
    res.status(err.status || 400).json({ error: err.message || 'Erro inesperado.' });
  });

  return { app, cfg, db, queue, settings, library, store, generator, videos, copy, close: () => { queue.stop(); db.close(); } };
}
