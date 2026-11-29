// Central de produção: transforma as seleções (cores × modelos × ambientes × ângulos × poses)
// em uma lista de tarefas para a fila.
import { MODEL_OPTIONS } from '../prompt/options.js';
import { fidelityWarnings } from '../prompt/builder.js';

const label = (group, id) => MODEL_OPTIONS[group]?.find((x) => x.id === id)?.label || id;

/**
 * plan = {
 *   base: { provider, model_id, aspect, quality, resolution, photoStyle, userPrompt, model:{...}, refs:{...}, locks },
 *   product: { name, notes, refs:{roupa:[], roupa_costas:[]...}, colors:[{name, hex, refs?:{...}, original?:bool}] },
 *   colors: [índices ou nomes] (opcional — padrão: todas), modelIds:[], environmentIds:[], views:[], poses:[], variations: 1
 * }
 */
export function planCombinations(plan, db) {
  const base = plan.base || {};
  const product = plan.product || {};
  const allColors = product.colors?.length ? product.colors : [null];
  const colors = plan.colors?.length ? allColors.filter((c, i) => plan.colors.includes(i) || plan.colors.includes(c?.name)) : allColors;
  const models = plan.modelIds?.length ? plan.modelIds : [null];
  const envs = plan.environmentIds?.length ? plan.environmentIds : [null];
  const views = plan.views?.length ? plan.views : [base.model?.view || 'frente'];
  const poses = plan.poses?.length ? plan.poses : [base.model?.pose || null];
  const variations = Math.max(1, Math.min(10, Number(plan.variations) || 1));

  const nameOf = (type, id) => (id ? db.get('SELECT name FROM items WHERE id = ? AND type = ?', id, type)?.name || id : null);
  const jobs = [];
  for (const color of colors) for (const modelId of models) for (const envId of envs) for (const view of views) for (const pose of poses) for (let v = 0; v < variations; v++) {
    const refs = structuredClone(base.refs || {});
    for (const [k, ids] of Object.entries(product.refs || {})) refs[k] = [...(refs[k] || []), ...ids];
    let recolor = false;
    if (color?.refs && Object.values(color.refs).some((a) => a?.length)) {
      // a cor tem fotos próprias: elas substituem as fotos de roupa da peça
      for (const k of Object.keys(refs)) if (k.startsWith('roupa')) delete refs[k];
      for (const [k, ids] of Object.entries(color.refs)) refs[k] = [...ids];
    } else if (color && !color.original) {
      recolor = true;
    }
    const params = {
      ...base, type: 'generate', refs,
      model: { ...(base.model || {}), view, ...(pose ? { pose } : {}) },
      modelId: modelId || base.modelId, environmentId: envId || base.environmentId,
      product: { name: product.name, notes: product.notes, color: color ? { name: color.name, hex: color.hex } : undefined, recolor },
      ...(Number.isInteger(base.seed) ? { seed: base.seed + v } : {}),
    };
    const labels = {
      produto: product.name || 'produto', cor: color?.name || 'original',
      modelo: nameOf('modelo', params.modelId) || 'modelo', ambiente: nameOf('ambiente', params.environmentId) || 'ambiente',
      angulo: label('view', view), pose: pose ? label('pose', pose) : 'livre', variacao: v + 1,
    };
    const warnings = fidelityWarnings(params);
    if (recolor) warnings.push(`Cor "${color.name}" sem foto própria: a IA vai recolorir a peça a partir da foto original.`);
    jobs.push({ params, labels, warnings });
  }
  return jobs;
}
