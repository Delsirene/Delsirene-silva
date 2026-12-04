// TEXTOS PARA TIKTOK SHOP: título do produto, descrição, destaques, legenda do vídeo, hashtags,
// ganchos dos 3 primeiros segundos e roteiro de fala, a partir da foto + dados da peça.
import sharp from 'sharp';
import { httpJson, ProviderError } from '../providers/base.js';

export const TONES = [
  { id: 'fofo', label: 'Fofo e acolhedor' },
  { id: 'elegante', label: 'Elegante e sofisticado' },
  { id: 'direto', label: 'Direto e vendedor' },
  { id: 'amiga', label: 'Papo de amiga' },
];

export function buildCopyPrompt(o = {}) {
  const tone = TONES.find((t) => t.id === o.tone)?.label || TONES[0].label;
  return `Você é especialista em vendas de moda feminina no TikTok Shop Brasil.
Analise a foto da peça e crie os textos de venda em português do Brasil. Tom: ${tone}.

Dados informados pela vendedora (use exatamente; não contradiga):
- Produto: ${o.productName || '(não informado — descreva pelo que vê)'}
- Cor: ${o.color || '(pela foto)'}
- Detalhes reais da peça: ${o.notes || '(nenhum além da foto)'}
- Tamanhos: ${o.sizes || '(não informado)'}
- Preço: ${o.price || '(não informado)'}

Regras obrigatórias:
1. NUNCA invente material, composição, medidas, bolsos, forro ou qualquer detalhe que não esteja na foto ou nos dados. Se não souber, não mencione.
2. Título do produto (TikTok Shop): até 120 caracteres, sem emojis, sem CAIXA ALTA, sem palavras promocionais (frete grátis, promoção, oferta, mais vendido, barato) e sem promessas. Estrutura: tipo de peça + característica principal + estilo/ocasião + cor.
3. Legenda do vídeo: curta, natural, pode ter até 3 emojis delicados, termina com uma chamada para ação (ex.: "toca no carrinho").
4. Hashtags: 5 a 8, relevantes para moda feminina no Brasil, em minúsculas, sem acento.
5. Ganchos: frases para os 3 primeiros segundos do vídeo, que prendem a atenção sem exagero.
6. Roteiro de fala: 10 a 15 segundos falados, primeira pessoa, natural (como uma amiga mostrando a roupa).

Responda APENAS com JSON válido neste formato:
{"titulo":"","titulos_alternativos":["","",""],"descricao":"","destaques":["","","","",""],"legenda":"","hashtags":["#..."],"ganchos":["","","","",""],"roteiro":"","palavras_chave":["",""]}`;
}

function parseJson(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) throw new ProviderError('A IA não devolveu os textos no formato esperado. Tente de novo.', { retryable: true });
  try { return JSON.parse(m[0]); } catch { throw new ProviderError('A IA devolveu um texto inválido. Tente de novo.', { retryable: true }); }
}

export function createCopyService({ store, settings }) {
  function pickProvider(requested) {
    if (requested === 'mock') return 'mock';
    if (requested && requested !== 'auto') return requested;
    const pref = settings.get().textProvider;
    if (pref && pref !== 'auto') return pref;
    if (settings.getKey('gemini')) return 'gemini';
    if (settings.getKey('openai')) return 'openai';
    throw new ProviderError('Para criar textos, cadastre uma chave do Google Gemini ou da OpenAI em Ajustes.');
  }

  async function generate(o = {}) {
    const provider = pickProvider(o.provider);
    const prompt = buildCopyPrompt(o);
    const img = o.imageId ? await sharp(store.readRef(o.imageId)).resize({ width: 1024, height: 1024, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer() : null;
    const s = settings.get();
    let data;
    if (provider === 'mock') {
      const n = o.productName || 'Conjunto';
      data = {
        titulo: `${n} feminino ${o.color || ''} confortável para o dia a dia`.replace(/\s+/g, ' ').trim(),
        titulos_alternativos: [`${n} feminino casual`, `${n} feminino elegante`, `${n} básico feminino`],
        descricao: `${n} com caimento leve e visual delicado. (texto de teste)`,
        destaques: ['Caimento leve', 'Combina com tudo', 'Visual delicado', 'Fácil de usar', 'Ótimo para o dia a dia'],
        legenda: 'Olha esse caimento 🤍 toca no carrinho pra garantir o seu!',
        hashtags: ['#modafeminina', '#lookdodia', '#tiktokshop', '#provador', '#achadinhos'],
        ganchos: ['Achei o look perfeito', 'Olha o caimento disso', 'Você precisa ver de perto', 'Meu novo favorito', 'Provei e amei'],
        roteiro: `Gente, olha esse ${n.toLowerCase()}! O tecido é levinho e o caimento é lindo. Toca no carrinho aqui embaixo!`,
        palavras_chave: [n.toLowerCase(), 'moda feminina'],
        simulado: true,
      };
    } else if (provider === 'gemini') {
      const key = settings.getKey('gemini');
      if (!key) throw new ProviderError('Chave do Google Gemini não configurada.');
      const model = s.textModel?.gemini || 'gemini-2.5-flash';
      const parts = [...(img ? [{ inlineData: { mimeType: 'image/jpeg', data: img.toString('base64') } }] : []), { text: prompt }];
      const r = await httpJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0.8 } }),
      }, 'Google Gemini');
      data = parseJson((r.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join(''));
    } else if (provider === 'openai') {
      const key = settings.getKey('openai');
      if (!key) throw new ProviderError('Chave da OpenAI não configurada.');
      const model = s.textModel?.openai || 'gpt-4.1-mini';
      const content = [{ type: 'text', text: prompt }, ...(img ? [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${img.toString('base64')}` } }] : [])];
      const r = await httpJson('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: 'user', content }], response_format: { type: 'json_object' }, temperature: 0.8 }),
      }, 'OpenAI');
      data = parseJson(r.choices?.[0]?.message?.content);
    } else {
      throw new ProviderError(`Provedor de texto desconhecido: ${provider}`);
    }
    // limpeza e garantias das regras de título
    if (data.titulo) data.titulo = String(data.titulo).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    data.hashtags = (data.hashtags || []).map((h) => (String(h).startsWith('#') ? h : `#${h}`).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ''));
    return { provider, texts: data };
  }

  return { generate };
}
