// Executa UMA geração ou edição: resolve itens salvos, monta o prompt, carrega referências,
// chama o provedor e salva o resultado com todos os metadados (para "recuperar configuração").
import sharp from 'sharp';
import { getProvider } from '../providers/index.js';
import { estimateCost } from '../providers/pricing.js';
import { buildGenerationPrompt, buildEditPrompt } from '../prompt/builder.js';
import { maskToOpenAIAlpha, compositeWithMask, localUpscale } from './images.js';
import { removeBackground } from './background.js';

export function createGenerator({ db, store, settings, videos }) {
  /** Mescla modelo/ambiente salvos na biblioteca com o que veio no pedido. */
  function resolveParams(params) {
    const p = structuredClone(params);
    p.refs = { ...(p.refs || {}) };
    if (p.modelId) {
      const it = db.get("SELECT * FROM items WHERE id = ? AND type = 'modelo'", p.modelId);
      if (it) {
        p.model = { ...(it.data?.attrs || {}), ...(p.model || {}) };
        p.modelName = it.name;
        if (it.data?.refs?.length) p.refs.modelo = [...new Set([...(p.refs.modelo || []), ...it.data.refs])];
      }
    }
    if (p.environmentId) {
      const it = db.get("SELECT * FROM items WHERE id = ? AND type = 'ambiente'", p.environmentId);
      if (it) {
        p.environment = { name: it.name, description: it.data?.description, custom: { ...(it.data?.custom || {}), ...(p.environment?.custom || {}) } };
        if (it.data?.refs?.length) p.refs.ambiente = [...new Set([...(p.refs.ambiente || []), ...it.data.refs])];
      }
    }
    for (const k of Object.keys(p.refs)) if (!p.refs[k]?.length) delete p.refs[k];
    return p;
  }

  function preview(params) {
    const p = resolveParams(params);
    const built = p.type === 'edit' ? buildEditPrompt(p) : buildGenerationPrompt(p);
    const prov = getProvider(p.provider || settings.get().defaultProvider);
    const model = p.model_id || settings.get().defaultModel[prov.id];
    const refCount = built.refList.length + (p.type === 'edit' ? 1 : 0);
    const info = prov.models.find((m) => m.id === model);
    const warnings = [...built.warnings];
    if (info && refCount > info.maxRefs) warnings.push(`${info.label} aceita até ${info.maxRefs} imagem(ns); as excedentes serão ignoradas.`);
    const usd = estimateCost({ model, quality: p.quality, resolution: p.resolution, refCount });
    return {
      prompt: p.promptOverride || built.prompt, refList: built.refList, warnings, provider: prov.id, model,
      cost: usd == null ? null : { usd, brl: Math.round(usd * settings.get().usdToBrl * 100) / 100 },
    };
  }

  async function run(job, opts = {}) {
    if (job.params?.type === 'video') return videos.run(job, opts);
    return runImage(job, opts);
  }

  async function runImage(job, { signal, attempt = 1 } = {}) {
    const s = settings.get();
    const p = resolveParams(job.params);
    const prov = getProvider(p.provider || s.defaultProvider);
    const model = p.model_id || s.defaultModel[prov.id];
    const modelInfo = prov.models.find((m) => m.id === model) || { maxRefs: 8 };
    const isEdit = p.type === 'edit';
    const built = isEdit ? buildEditPrompt(p) : buildGenerationPrompt(p);
    const prompt = p.promptOverride || built.prompt;
    const warnings = [...(job.warnings || []), ...built.warnings];

    let source = null;
    if (isEdit) {
      if (!p.sourceImageId) throw new Error('Edição sem imagem de origem.');
      source = store.readRef(p.sourceImageId);
    }
    const maskBuf = p.mask ? store.readRef(p.mask) : null;

    // Ampliação local: não chama nenhuma IA
    if (isEdit && p.tool === 'ampliar' && (p.toolOptions?.method || 'local') === 'local') {
      const out = await localUpscale(source, Number(p.toolOptions?.factor) || 2);
      const saved = await store.saveGenerated(out, {
        ...meta(job, p), provider: 'local', model: 'lanczos', kind: 'edicao', prompt: 'Ampliação local (Lanczos 2x)', cost: 0, warnings,
      });
      return { imageIds: [saved.id], cost: 0, warnings };
    }

    // Tirar fundo: local (grátis, sem IA) ou com IA da OpenAI
    if (isEdit && p.tool === 'fundo') {
      const o = p.toolOptions || {};
      const method = o.method === 'ia' ? 'ia' : 'local';
      const out = await removeBackground(source, { method, key: settings.getKey('openai'), model: s.defaultModel.openai, signal, background: o.background || 'transparente', shadow: !!o.shadow });
      const usd = method === 'ia' ? 0.25 : 0;
      const saved = await store.saveGenerated(out, {
        ...meta(job, p), provider: method === 'ia' ? 'openai' : 'local', model: method === 'ia' ? s.defaultModel.openai : 'remocao-de-fundo', kind: 'edicao',
        prompt: `Fundo removido (${method === 'ia' ? 'IA' : 'local'}) · fundo: ${o.background || 'transparente'}${o.shadow ? ' · com sombra' : ''}`, cost: usd, warnings,
      });
      return { imageIds: [saved.id], cost: usd, warnings };
    }

    let refs = built.refList;
    const maxRefs = modelInfo.maxRefs - (isEdit ? 1 : 0);
    if (refs.length > maxRefs) {
      warnings.push(`Apenas ${Math.max(maxRefs, 0)} referência(s) usadas (limite do modelo).`);
      refs = refs.slice(0, Math.max(maxRefs, 0));
    }
    const images = refs.map((r) => ({ buf: store.readRef(r.id), role: r.role }));
    if (source) images.unshift({ buf: source, role: 'origem' });

    let providerMask = null;
    if (maskBuf && prov.id === 'openai') {
      const { width, height } = await sharp(source).metadata();
      providerMask = await maskToOpenAIAlpha(maskBuf, width, height);
    }

    const aspect = isEdit && !p.aspect ? await aspectOf(source) : (p.aspect || s.defaultAspect);
    const result = await prov.run({
      key: settings.getKey(prov.id), model, prompt, images, mask: providerMask, aspect,
      quality: p.quality || s.defaultQuality, resolution: p.resolution || '2K',
      seed: Number.isInteger(p.seed) ? p.seed : undefined, filter: s.providerFilter,
      signal, attempt, params: p, settings: s,
    });

    const usd = estimateCost({ model, quality: p.quality, resolution: p.resolution, refCount: images.length });
    const ids = [];
    for (let buf of result.images) {
      if (maskBuf && source) buf = await compositeWithMask(source, buf, maskBuf);
      const saved = await store.saveGenerated(buf, {
        ...meta(job, p), provider: prov.id, model, kind: isEdit ? 'edicao' : 'geracao', prompt, cost: usd, warnings,
      });
      ids.push(saved.id);
    }
    return { imageIds: ids, cost: usd, warnings };
  }

  function meta(job, p) {
    const { promptOverride, ...params } = job.params;
    return {
      folder_id: p.folder_id, project_id: p.project_id, batch_id: job.batch_id, job_id: job.id,
      parent_id: p.sourceImageId || null, labels: job.labels || {}, params: { ...params, ...(promptOverride ? { promptOverride } : {}) },
    };
  }

  return { run, preview, resolveParams };
}

async function aspectOf(buf) {
  const { width, height } = await sharp(buf).metadata();
  const r = width / height;
  const known = { '9:16': 9 / 16, '4:5': 0.8, '1:1': 1, '16:9': 16 / 9, '3:4': 0.75, '2:3': 2 / 3, '4:3': 4 / 3, '3:2': 1.5 };
  return Object.entries(known).sort((a, b) => Math.abs(a[1] - r) - Math.abs(b[1] - r))[0][0];
}
