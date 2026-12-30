// Janelas de: textos para TikTok Shop, tirar fundo e detectar cores.
import { h, modal, toast, field, select, chips, store, fmtCost } from '../ui.js';
import { GET, POST, imgThumb } from '../api.js';
import { getMeta } from '../state.js';
import { watchBatch } from './jobs.js';

// ---------------- TEXTOS TIKTOK SHOP ----------------
const COPY_FIELDS = [
  ['titulo', 'Título do produto'], ['titulos_alternativos', 'Títulos alternativos'], ['descricao', 'Descrição'], ['destaques', 'Destaques'],
  ['legenda', 'Legenda do vídeo'], ['hashtags', 'Hashtags'], ['ganchos', 'Ganchos (3 primeiros segundos)'], ['roteiro', 'Roteiro de fala'], ['palavras_chave', 'Palavras-chave'],
];
const asText = (k, v) => (Array.isArray(v) ? (k === 'hashtags' ? v.join(' ') : v.map((x) => `• ${x}`).join('\n')) : String(v || ''));

export function renderTexts(texts) {
  const copyBtn = (txt) => h('button.btn.sm.ghost', { onclick: async () => { try { await navigator.clipboard.writeText(txt); toast('Copiado ✓'); } catch { toast('Não deu para copiar automaticamente', 'err'); } } }, '📋 copiar');
  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    COPY_FIELDS.filter(([k]) => texts[k] && (!Array.isArray(texts[k]) || texts[k].length)).map(([k, label]) => {
      const txt = asText(k, texts[k]);
      return h('div.card', { style: { padding: '12px' } }, h('div.row', h('b', { style: { fontSize: '.85rem' } }, label), h('span.spacer'), copyBtn(txt)),
        h('div', { style: { whiteSpace: 'pre-wrap', fontSize: '.9rem', marginTop: '4px' } }, txt));
    }),
    texts.simulado ? h('div.warn-box', 'Textos de teste (simulador). Cadastre a chave do Gemini ou da OpenAI para textos reais.') : null);
}

export async function openCopyModal(imageId, defaults = {}) {
  const meta = await getMeta();
  const o = { imageId, tone: 'fofo', provider: 'auto', ...store.get('copy.last', {}), ...defaults };
  const out = h('div', { style: { marginTop: '14px' } });
  const hist = h('div');
  const btn = h('button.btn.primary', { onclick: gen }, '✍️ Criar textos');
  async function gen() {
    btn.disabled = true; btn.textContent = 'Escrevendo…';
    try {
      store.set('copy.last', { tone: o.tone, sizes: o.sizes, provider: o.provider });
      const { item } = await POST('/api/copy', o);
      out.replaceChildren(renderTexts(item.data.texts));
      loadHist();
    } catch (e) { toast(e.message, 'err'); } finally { btn.disabled = false; btn.textContent = '✍️ Criar de novo'; }
  }
  async function loadHist() {
    if (!imageId) return;
    const { items } = await GET(`/api/copy?imageId=${imageId}`);
    hist.replaceChildren(items.length ? h('details', h('summary', { style: { cursor: 'pointer', fontWeight: 700, fontSize: '.85rem' } }, `Textos anteriores desta foto (${items.length})`),
      items.map((it) => h('button.btn.sm.ghost', { style: { margin: '4px' }, onclick: () => out.replaceChildren(renderTexts(it.data.texts)) }, it.name.slice(0, 50)))) : '');
  }
  const body = h('div',
    h('div.row', { style: { alignItems: 'flex-start', flexWrap: 'nowrap' } },
      imageId ? h('img', { src: imgThumb(imageId), style: { width: '86px', height: '115px', objectFit: 'cover', borderRadius: '14px', flex: 'none' } }) : null,
      h('div.grid2', { style: { flex: 1 } },
        field('Nome do produto', h('input', { value: o.productName || '', placeholder: 'Conjunto Lia', oninput: (e) => { o.productName = e.target.value; } })),
        field('Cor', h('input', { value: o.color || '', placeholder: 'rosa bebê', oninput: (e) => { o.color = e.target.value; } })),
        field('Tamanhos', h('input', { value: o.sizes || '', placeholder: 'P, M, G', oninput: (e) => { o.sizes = e.target.value; } })),
        field('Preço', h('input', { value: o.price || '', placeholder: 'R$ 89,90', oninput: (e) => { o.price = e.target.value; } })))),
    field('Detalhes reais da peça (a IA não inventa nada além disso e da foto)', h('input', { value: o.notes || '', placeholder: 'tecido canelado, cós com elástico, sem bolsos', oninput: (e) => { o.notes = e.target.value; } })),
    h('div.section-label', 'Tom'), chips(meta.tones, o.tone, (v) => { o.tone = v; }),
    h('div.row', { style: { marginTop: '12px' } }, field('IA de texto', select([{ id: 'auto', label: 'Automático' }, { id: 'gemini', label: 'Google Gemini' }, { id: 'openai', label: 'OpenAI' }, { id: 'mock', label: 'Teste (simulado)' }], o.provider, (v) => { o.provider = v || 'auto'; }, { empty: null })), h('span.spacer'), btn),
    hist, out);
  modal('✍️ Textos para TikTok Shop', body, { wide: true });
  loadHist();
}

// ---------------- TIRAR FUNDO ----------------
export async function openBackgroundModal(imageId) {
  const caps = await GET('/api/capabilities').catch(() => ({}));
  const o = { method: caps.localBackgroundRemoval ? 'local' : 'ia', background: 'transparente', shadow: false };
  const results = h('div.gallery', { style: { marginTop: '12px' } });
  const colorIn = h('input', { type: 'color', value: '#FCE1EC', oninput: (e) => { o.background = e.target.value; } });
  const body = h('div',
    h('div.section-label', 'Como remover'),
    chips([{ id: 'local', label: caps.localBackgroundRemoval ? '💻 No computador (grátis, preserva tudo)' : '💻 No computador (não instalado)' }, { id: 'ia', label: '🤖 Com IA da OpenAI (~US$ 0,25)' }], o.method, (v) => { o.method = v; }),
    h('div.section-label', 'Novo fundo'),
    h('div.row', chips([{ id: 'transparente', label: '▦ Transparente (PNG)' }, { id: 'branco', label: '⬜ Branco' }, { id: 'cor', label: '🎨 Cor:' }], o.background, (v) => { o.background = v === 'cor' ? colorIn.value : v; }), colorIn),
    h('label.switch', { style: { marginTop: '10px' } }, h('input', { type: 'checkbox', onchange: (e) => { o.shadow = e.target.checked; } }), 'Sombra suave (fica mais natural no catálogo)'),
    h('div.row', { style: { marginTop: '14px', justifyContent: 'flex-end' } }, h('button.btn.primary', {
      onclick: async () => {
        try {
          const { batch } = await POST('/api/edit', { params: { sourceImageId: imageId, tool: 'fundo', toolOptions: o } });
          const holder = h('div', { style: { display: 'contents' } }); results.prepend(holder); watchBatch(batch.id, holder);
          toast('Tirando o fundo… ✂️');
        } catch (e) { toast(e.message, 'err'); }
      },
    }, '✂️ Tirar fundo')),
    results);
  modal('✂️ Tirar fundo', body);
}

// ---------------- CORES ----------------
/** Detecta as cores principais da peça numa foto (asset ou imagem). */
export async function detectColors(id, count = 4) {
  const { colors } = await POST('/api/palette', { [id.startsWith('i_') ? 'imageId' : 'assetId']: id, count });
  return colors;
}
export function colorChips(colors, onpick) {
  return h('div.chips', colors.map((c) => h('button.chip', { type: 'button', onclick: () => onpick(c) },
    h('span', { style: { width: '14px', height: '14px', borderRadius: '50%', background: c.hex, display: 'inline-block', border: '1px solid #0001' } }), `${c.name} · ${c.percent}%`)));
}
export { fmtCost };
