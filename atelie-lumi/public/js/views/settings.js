// AJUSTES: chaves de API (guardadas só no servidor), padrões, limites da fila, backup.
import { h, toast, field, select, card } from '../ui.js';
import { GET, PUT, api, fileUrl, getToken, setToken } from '../api.js';
import { getMeta, providerModels } from '../state.js';

const PROVIDER_INFO = {
  gemini: { name: 'Google Gemini (Nano Banana)', url: 'https://aistudio.google.com/apikey', tip: 'Recomendado: melhor com várias referências e proporções nativas (9:16, 4:5…).' },
  openai: { name: 'OpenAI (GPT Image)', url: 'https://platform.openai.com/api-keys', tip: 'Ótimo para edição com área selecionada.' },
  flux: { name: 'FLUX — Black Forest Labs', url: 'https://dashboard.bfl.ai/', tip: 'FLUX.2 com várias referências e Ultra no modo realista.' },
  vertex: { name: 'Google Cloud Vertex AI (vídeos Veo)', url: 'https://console.cloud.google.com/vertex-ai', tip: 'Para criar VÍDEOS. No Google Cloud, ative o Vertex AI em "modo express" e crie uma chave de API. É uma chave diferente da do Gemini.' },
};

export async function renderSettings(root) {
  const meta = await getMeta(true);
  let { settings, keys } = await GET('/api/settings');
  const keysBox = h('div');

  const renderKeys = () => keysBox.replaceChildren(...Object.entries(PROVIDER_INFO).map(([id, info]) => {
    const k = keys[id];
    const input = h('input', { type: 'password', placeholder: k.configured ? `configurada: ${k.masked}` : 'cole a chave aqui', autocomplete: 'off' });
    const saveKey = async () => {
      if (!input.value.trim()) return;
      ({ keys } = await PUT('/api/settings/keys', { provider: id, key: input.value.trim() }));
      await getMeta(true);
      toast('Chave salva com segurança no servidor 🔒', 'ok');
      renderKeys();
    };
    const dropKey = async () => {
      ({ keys } = await PUT('/api/settings/keys', { provider: id, key: '' }));
      await getMeta(true);
      renderKeys();
    };
    return h('div.card', { style: { padding: '14px' } },
      h('div.row', h('b', info.name),
        h('span.badge', { style: { background: k.configured ? '#E3F5EC' : '#FDE8EC' } }, k.configured ? `✓ ativa${k.source === 'env' ? ' (.env)' : ''}` : 'sem chave'),
        h('span.spacer'), h('a', { href: info.url, target: '_blank', rel: 'noopener' }, 'obter chave ↗')),
      h('small', info.tip),
      h('div.row', { style: { marginTop: '8px', flexWrap: 'nowrap' } }, input,
        h('button.btn.primary.sm', { onclick: saveKey }, 'Salvar'),
        k.configured && k.source !== 'env' ? h('button.btn.sm.danger', { onclick: dropKey }, 'Tirar chave') : null));
  }));
  renderKeys();

  const s = structuredClone(settings);
  const saveSettings = async () => { ({ settings } = await PUT('/api/settings', s)); toast('Ajustes salvos ✓', 'ok'); };
  const models = providerModels();
  const conc = (id) => field(meta.providers.find((p) => p.id === id).label,
    h('input', { type: 'number', min: 1, max: 20, value: s.concurrency[id], oninput: (e) => { s.concurrency[id] = Number(e.target.value) || 1; } }));

  const importInput = h('input', {
    type: 'file', accept: '.zip,.json', class: 'hidden',
    onchange: async (e) => {
      const fd = new FormData();
      fd.append('file', e.target.files[0]);
      try {
        const r = await api('POST', '/api/backup/import', fd);
        toast(`Backup importado: ${r.imported.images} imagens, ${r.imported.items} itens ✓`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
    },
  });

  const priceText = (p) => (p.byQuality ? Object.entries(p.byQuality).map(([q, v]) => `${q} $${v}`).join(' · ')
    : p.byRes ? Object.entries(p.byRes).map(([r, v]) => `${r} $${v}`).join(' · ') : `$${p.base}`);

  root.replaceChildren(
    h('div.page-head', h('div', h('h1', 'Ajustes ', h('span.sparkle', '⚙️')), h('p', 'Provedores de IA, padrões, fila e backup.'))),
    h('div.studio',
      h('div',
        card('Chaves de API', '🔑',
          h('div.info-box', { style: { marginBottom: '10px' } }, 'As chaves ficam guardadas criptografadas no servidor do Ateliê e nunca são enviadas de volta para o navegador.'),
          keysBox),
        card('Padrões', '✿',
          h('div.grid2',
            field('Provedor padrão', select(meta.providers.map((p) => ({ id: p.id, label: p.label })), s.defaultProvider, (v) => { s.defaultProvider = v; }, { empty: null })),
            field('Proporção padrão', select(Object.entries(meta.aspects).map(([id, a]) => ({ id, label: a.label })), s.defaultAspect, (v) => { s.defaultAspect = v; }, { empty: null })),
            ...meta.providers.filter((p) => p.id !== 'mock').map((p) => field(`Modelo padrão · ${p.label}`,
              select(models.filter((m) => m.provider === p.id), s.defaultModel[p.id], (v) => { s.defaultModel[p.id] = v; }, { empty: null }))),
            field('Qualidade padrão', select([{ id: 'baixa', label: 'Rascunho' }, { id: 'media', label: 'Média' }, { id: 'alta', label: 'Alta' }], s.defaultQuality, (v) => { s.defaultQuality = v; }, { empty: null })),
            field('Cotação do dólar (custo em R$)', h('input', { type: 'number', step: '0.01', value: s.usdToBrl, oninput: (e) => { s.usdToBrl = Number(e.target.value) || 5; } })),
            field('IA para textos TikTok Shop', select([{ id: 'auto', label: 'Automático (Gemini, senão OpenAI)' }, { id: 'gemini', label: 'Google Gemini' }, { id: 'openai', label: 'OpenAI' }], s.textProvider, (v) => { s.textProvider = v; }, { empty: null })),
            field('Modelo de vídeo padrão', select(meta.videoProviders.find((p) => p.id === 'veo').models, s.defaultVideoModel, (v) => { s.defaultVideoModel = v; }, { empty: null })),
            field('Filtro de conteúdo do provedor', select([{ id: 'minimo', label: 'Mínimo permitido pelo provedor' }, { id: 'padrao', label: 'Padrão do provedor' }], s.providerFilter, (v) => { s.providerFilter = v; }, { empty: null }))),
          h('small', { style: { display: 'block', marginTop: '6px' } }, 'O filtro "mínimo" usa a configuração mais permissiva que cada provedor oferece oficialmente. As políticas de uso de cada provedor continuam valendo.'),
          h('div.row', { style: { marginTop: '12px' } }, h('button.btn.primary', { onclick: saveSettings }, 'Salvar padrões'))),
        card('Fila de processamento', '⏳',
          h('small', 'Quantas imagens cada provedor processa ao mesmo tempo (respeite os limites da sua conta).'),
          h('div.grid2', { style: { marginTop: '8px' } }, conc('gemini'), conc('openai'), conc('flux'), conc('mock'),
            field('Google Veo (vídeos)', h('input', { type: 'number', min: 1, max: 10, value: s.concurrency.veo ?? 2, oninput: (e) => { s.concurrency.veo = Number(e.target.value) || 1; } })),
            field('Tentativas automáticas em caso de erro', h('input', { type: 'number', min: 1, max: 6, value: s.maxAttempts, oninput: (e) => { s.maxAttempts = Number(e.target.value) || 3; } }))),
          h('div.row', { style: { marginTop: '12px' } }, h('button.btn.primary', { onclick: saveSettings }, 'Salvar fila')))),
      h('div',
        card('Backup — nunca perca nada', '💾',
          h('p', h('small', 'Exporta banco de dados, configurações, biblioteca e todas as imagens num único ZIP. Guarde no Google Drive/iCloud. Para levar a outra instalação, use Importar (nada é apagado; itens repetidos são ignorados).')),
          h('div.row',
            h('a.btn.primary', { href: fileUrl('/api/backup/export') }, '⬇️ Backup completo (com imagens)'),
            h('a.btn', { href: fileUrl('/api/backup/export?files=0') }, '⬇️ Só configurações'),
            h('button.btn.ghost', { onclick: () => importInput.click() }, '⬆️ Importar backup'), importInput)),
        card('API interna (Claude Code / automações)', '🤖',
          h('p', h('small', 'Todas as funções do app estão disponíveis em /api — gerar, editar, lotes, filas, galeria e downloads.')),
          h('div.row', h('a.btn', { href: fileUrl('/api/docs'), target: '_blank' }, '📖 Documentação da API')),
          field('Token de acesso deste navegador (se o servidor usa APP_TOKEN)',
            h('div.row', { style: { flexWrap: 'nowrap' } }, h('input', { type: 'password', value: getToken(), id: 'tokIn' }),
              h('button.btn.sm', { onclick: () => { setToken(document.getElementById('tokIn').value); toast('Token salvo neste navegador'); } }, 'Salvar')))),
        card('Custos estimados por imagem', '💸',
          h('small', 'Valores públicos aproximados em US$ (confira o painel do provedor; mudam com frequência).'),
          h('dl.kv', { style: { marginTop: '8px' } },
            Object.entries(meta.pricing).filter(([k]) => k !== 'mock-v1').map(([k, p]) => [h('dt', k), h('dd', priceText(p))]),
            Object.entries(meta.videoPricing).filter(([k]) => !k.startsWith('mock')).map(([k, p]) => [h('dt', k), h('dd', `vídeo: $${p.audio}/s com áudio · $${p.mute}/s sem`)]))))));
}
