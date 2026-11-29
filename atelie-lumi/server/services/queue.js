// Fila de geração persistente (sobrevive a reinícios). Controla simultaneidade por provedor,
// progresso individual, cancelamento e novas tentativas com espera crescente.
import { newId, now } from '../db.js';

export const STATUS = { PENDING: 'pendente', RUNNING: 'processando', DONE: 'concluido', ERROR: 'erro', CANCELED: 'cancelado' };

export function createQueue({ db, generator, settings, autostart = true }) {
  const running = new Map(); // jobId -> AbortController
  const retryAt = new Map(); // jobId -> timestamp
  const listeners = new Set();
  let timer = null;
  let ticking = false;

  db.run(`UPDATE jobs SET status = ? WHERE status = ?`, STATUS.PENDING, STATUS.RUNNING);

  const emit = (ev) => { for (const fn of listeners) { try { fn(ev); } catch { /* ok */ } } };

  function createBatch({ name, project_id = null, folder_id = null, config = {}, jobs }) {
    if (!jobs?.length) throw new Error('Nenhuma combinação para gerar.');
    const batch = { id: newId('b_'), name: name || 'Geração', project_id, folder_id, status: 'ativo', config, total: jobs.length, created_at: now() };
    db.tx(() => {
      db.insert('batches', batch);
      jobs.forEach((j, i) => db.insert('jobs', {
        id: newId('j_'), batch_id: batch.id, seq: i, type: j.params.type || 'generate', status: STATUS.PENDING,
        provider: j.params.provider || settings.get().defaultProvider,
        params: { ...j.params, folder_id: j.params.folder_id ?? folder_id, project_id: j.params.project_id ?? project_id },
        labels: j.labels || {}, warnings: j.warnings || [], attempts: 0, created_at: now(),
      }));
    });
    kick();
    return getBatch(batch.id);
  }

  function getBatch(id) {
    const b = db.get('SELECT * FROM batches WHERE id = ?', id);
    if (!b) return null;
    const jobs = db.all('SELECT id, seq, type, status, provider, labels, warnings, attempts, error, image_id, video_id, cost, started_at, finished_at FROM jobs WHERE batch_id = ? ORDER BY seq', id);
    const counts = Object.fromEntries(Object.values(STATUS).map((s) => [s, 0]));
    for (const j of jobs) counts[j.status]++;
    const finished = counts[STATUS.DONE] + counts[STATUS.ERROR] + counts[STATUS.CANCELED];
    const cost = jobs.reduce((a, j) => a + (j.cost || 0), 0);
    return { ...b, counts, progress: jobs.length ? finished / jobs.length : 1, done: finished === jobs.length, cost: Math.round(cost * 10000) / 10000, jobs };
  }

  function listBatches(limit = 50) {
    return db.all('SELECT id FROM batches ORDER BY created_at DESC LIMIT ?', limit).map((b) => {
      const { jobs, ...rest } = getBatch(b.id);
      return rest;
    });
  }

  function getJob(id) {
    return db.get('SELECT * FROM jobs WHERE id = ?', id);
  }

  function cancelJob(id) {
    const j = getJob(id);
    if (!j) return null;
    if (j.status === STATUS.PENDING) db.update('jobs', id, { status: STATUS.CANCELED, finished_at: now() });
    if (j.status === STATUS.RUNNING) running.get(id)?.abort();
    return getJob(id);
  }
  function cancelBatch(id) {
    for (const j of db.all('SELECT id FROM jobs WHERE batch_id = ? AND status IN (?, ?)', id, STATUS.PENDING, STATUS.RUNNING)) cancelJob(j.id);
    return getBatch(id);
  }
  function retryJob(id) {
    const j = getJob(id);
    if (!j || ![STATUS.ERROR, STATUS.CANCELED].includes(j.status)) return j;
    db.update('jobs', id, { status: STATUS.PENDING, attempts: 0, error: null, finished_at: null });
    retryAt.delete(id);
    kick();
    return getJob(id);
  }
  function retryBatch(id) {
    for (const j of db.all('SELECT id FROM jobs WHERE batch_id = ? AND status IN (?, ?)', id, STATUS.ERROR, STATUS.CANCELED)) retryJob(j.id);
    return getBatch(id);
  }

  function runningCount(provider) {
    let n = 0;
    for (const [, c] of running) if (c.provider === provider) n++;
    return n;
  }

  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      const s = settings.get();
      const pending = db.all('SELECT * FROM jobs WHERE status = ? ORDER BY created_at, seq LIMIT 200', STATUS.PENDING);
      for (const job of pending) {
        if (running.has(job.id)) continue;
        if ((retryAt.get(job.id) || 0) > Date.now()) continue;
        const limit = Math.max(1, Number(s.concurrency?.[job.provider]) || 2);
        if (runningCount(job.provider) >= limit) continue;
        start(job, s);
      }
    } finally { ticking = false; }
  }

  function start(job, s) {
    const ctrl = new AbortController();
    ctrl.provider = job.provider;
    running.set(job.id, ctrl);
    const attempt = (job.attempts || 0) + 1;
    db.update('jobs', job.id, { status: STATUS.RUNNING, attempts: attempt, started_at: now(), error: null });
    emit({ type: 'job', id: job.id, status: STATUS.RUNNING });

    generator.run(job, { signal: ctrl.signal, attempt })
      .then((r) => {
        db.update('jobs', job.id, { status: STATUS.DONE, image_id: r.imageIds[0] || null, video_id: r.videoIds?.[0] || null, cost: r.cost ?? null, warnings: r.warnings, finished_at: now() });
        emit({ type: 'job', id: job.id, status: STATUS.DONE, imageIds: r.imageIds, videoIds: r.videoIds || [] });
      })
      .catch((e) => {
        const canceled = ctrl.signal.aborted || e.code === 'canceled';
        const maxA = Number(s.maxAttempts) || 3;
        if (!canceled && e.retryable && attempt < maxA) {
          retryAt.set(job.id, Date.now() + Math.min(30_000, 1000 * 2 ** attempt));
          db.update('jobs', job.id, { status: STATUS.PENDING, error: `Tentativa ${attempt} falhou: ${e.message}` });
        } else {
          db.update('jobs', job.id, { status: canceled ? STATUS.CANCELED : STATUS.ERROR, error: canceled ? 'Cancelado' : e.message, finished_at: now() });
        }
        emit({ type: 'job', id: job.id, status: canceled ? STATUS.CANCELED : STATUS.ERROR, error: e.message });
      })
      .finally(() => { running.delete(job.id); kick(); });
  }

  function kick() { setImmediate(() => tick()); }

  function startLoop() { if (!timer) timer = setInterval(tick, 700); kick(); }
  function stop() { clearInterval(timer); timer = null; for (const c of running.values()) c.abort(); }

  /** Aguarda um lote terminar (útil para testes e para a API interna com ?wait=1). */
  async function waitBatch(id, timeoutMs = 120_000) {
    const t0 = Date.now();
    for (;;) {
      const b = getBatch(id);
      if (!b || b.done) return b;
      if (Date.now() - t0 > timeoutMs) return b;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  if (autostart) startLoop();
  return {
    createBatch, getBatch, listBatches, getJob, cancelJob, cancelBatch, retryJob, retryBatch, waitBatch,
    startLoop, stop, onEvent: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    stats: () => ({ running: running.size, pending: db.get('SELECT COUNT(*) n FROM jobs WHERE status = ?', STATUS.PENDING).n }),
  };
}
