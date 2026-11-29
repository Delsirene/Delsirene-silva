// Roteador simples por hash (#/criar, #/editar/ID, #/lote, #/galeria, #/biblioteca, #/config).
import { h, toast } from './ui.js';
import { GET } from './api.js';
import { getMeta } from './state.js';
import { renderStudio } from './views/studio.js';
import { renderEdit } from './views/edit.js';
import { renderBatch } from './views/batch.js';
import { renderGallery } from './views/gallery.js';
import { renderLibrary } from './views/library.js';
import { renderSettings } from './views/settings.js';
import { renderVideos } from './views/videos.js';

const view = document.getElementById('view');
const ROUTES = { criar: renderStudio, editar: renderEdit, lote: renderBatch, galeria: renderGallery, biblioteca: renderLibrary, config: renderSettings, videos: renderVideos };

async function route() {
  const [path, qs] = (location.hash.slice(2) || 'criar').split('?');
  const [name, arg] = path.split('/');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.r === name));
  const fn = ROUTES[name] || renderStudio;
  view.replaceChildren(h('div.empty', h('div.loader'), 'carregando…'));
  try {
    await getMeta();
    const container = h('div');
    view.replaceChildren(container);
    await fn(container, arg || query, query);
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    view.replaceChildren(h('div.empty', h('div.big-e', '🥺'), 'Algo deu errado: ', e.message));
  }
}
addEventListener('hashchange', route);
route();

// Indicador da fila
const pill = document.getElementById('queuePill');
async function pollQueue() {
  try {
    const { queue } = await GET('/api/health');
    pill.textContent = queue.running || queue.pending ? `✿ Criando ${queue.running} · ${queue.pending} na fila` : 'Fila tranquila ♡';
  } catch { /* offline */ }
  setTimeout(pollQueue, 3000);
}
pollQueue();

getMeta().then((m) => {
  if (!m.providers.some((p) => p.id !== 'mock' && p.configured)) toast('Bem-vinda ao Ateliê Lumi ✿ Cadastre uma chave de IA em Ajustes para começar.');
}).catch(() => {});
