// Acompanha um lote/geração na fila e mostra cada imagem conforme fica pronta.
import { h, toast } from '../ui.js';
import { GET, POST, imgThumb, fileUrl } from '../api.js';
import { openImage } from './lightbox.js';

const ST = { pendente: 'Na fila', processando: 'Criando…', concluido: 'Pronta', erro: 'Erro', cancelado: 'Cancelada' };

export function watchBatch(batchId, container, { onDone, compact = false } = {}) {
  let stopped = false;
  let lastSig = '';
  async function loop() {
    if (stopped || !container.isConnected) return;
    try {
      const { batch } = await GET(`/api/batches/${batchId}`);
      const sig = JSON.stringify(batch.jobs.map((j) => [j.status, j.image_id, j.attempts]));
      if (sig !== lastSig) { lastSig = sig; render(batch); }
      if (batch.done) { onDone?.(batch); return; }
    } catch (e) { /* tenta de novo */ }
    setTimeout(loop, 1300);
  }
  function render(batch) {
    container.replaceChildren(...batch.jobs.map((j) => {
      if (j.status === 'concluido' && j.video_id) {
        return h('div.tile', { style: { cursor: 'default' } },
          h('video', { src: fileUrl(`/api/videos/${j.video_id}/file`), controls: true, playsInline: true, preload: 'metadata', style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: '#000' } }),
          h('div.badges', j.warnings?.length ? h('span.badge.warn', '⚠️ aviso') : h('span'), h('span.badge', '🎬')));
      }
      if (j.status === 'concluido' && j.image_id) {
        return h('div.tile', { draggable: true, ondragstart: (e) => e.dataTransfer.setData('text/lumi-image', j.image_id), onclick: () => openImage(j.image_id) },
          h('img', { src: imgThumb(j.image_id), loading: 'lazy' }),
          h('div.badges', j.warnings?.length ? h('span.badge.warn', '⚠️ aviso') : h('span'), h('span.badge', '✿')),
          compact ? null : h('div.lbl', [j.labels?.cor, j.labels?.angulo].filter(Boolean).join(' · ') || `Variação ${j.labels?.variacao || ''}`));
      }
      return h('div.tile.pending',
        h('div', j.status === 'processando' || j.status === 'pendente' ? h('div.loader') : h('div', { style: { fontSize: '2rem' } }, j.status === 'erro' ? '🥺' : '⏸'),
          h('b', { class: `st-${j.status}` }, ST[j.status]), j.attempts > 1 && j.status !== 'erro' ? h('div', h('small', `tentativa ${j.attempts}`)) : null,
          j.error && j.status === 'erro' ? h('div', h('small', j.error.slice(0, 160))) : null,
          j.status === 'erro' || j.status === 'cancelado' ? h('div', { style: { marginTop: '6px' } }, h('button.btn.sm', { onclick: async () => { await POST(`/api/jobs/${j.id}/retry`); toast('Tentando novamente…'); lastSig = ''; loop(); } }, '↻ Tentar de novo')) : null,
          j.status === 'pendente' ? h('div', { style: { marginTop: '6px' } }, h('button.btn.sm.ghost', { onclick: () => POST(`/api/jobs/${j.id}/cancel`) }, 'cancelar')) : null));
    }));
  }
  loop();
  return () => { stopped = true; };
}
