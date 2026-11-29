// Montador de prompts. Transforma as escolhas da interface em um prompt fotográfico detalhado,
// sempre com o estilo "light & airy / luz natural" como base e regras rígidas de fidelidade ao produto.
import { MODEL_OPTIONS, PHOTO_STYLES, ENV_CUSTOM_FIELDS } from './options.js';

export const BASE_STYLE = [
  'Ultra-realistic photograph that looks like a real photo taken with a high-end iPhone (main camera, natural processing).',
  'Light and airy photography, natural daylight photography, soft pastel photography.',
  'Soft diffused natural daylight coming in through windows, neutral and natural white balance, soft gentle shadows,',
  'elegant delicate pastel colors in the environment, natural photographic sharpness, true-to-life colors.',
].join(' ');

export const BASE_SKIN = 'Natural skin texture with visible fine pores and a subtle natural glow; no makeup or barely-perceptible makeup unless specified.';
export const BASE_FABRIC = 'Realistic fabric texture with natural folds, weave and drape; authentic, sophisticated residential setting.';

export const AVOID = 'Avoid: plastic or waxy skin, airbrushed skin, oversaturated colors, yellow or orange color cast, dark or moody lighting, heavy filters, HDR look, 3D render or CGI look, doll-like face, excessive retouching, artificial features, distorted anatomy, extra or fused fingers, warped text, watermarks.';

export const FIDELITY = [
  'PRODUCT FIDELITY IS THE HIGHEST PRIORITY: reproduce the garment from the clothing reference image(s) EXACTLY —',
  'identical color, fabric, cut, length, fit, neckline, sleeves, straps, print/pattern scale and construction.',
  'Do NOT invent or add pockets, buttons, zippers, belt loops, seams, prints, logos, embroidery, ruffles or any detail not visible in the reference.',
  'Do not remove details that exist in the reference. Product colors must stay faithful to the reference regardless of photographic style or lighting.',
].join(' ');

export const REF_ROLES = {
  roupa: { label: 'Roupa (frente)', en: 'CLOTHING reference — front of the garment (the product to reproduce exactly)' },
  roupa_costas: { label: 'Roupa (costas)', en: 'CLOTHING reference — back of the garment' },
  roupa_lateral: { label: 'Roupa (lateral)', en: 'CLOTHING reference — side of the garment' },
  roupa_detalhe: { label: 'Roupa (detalhe)', en: 'CLOTHING detail reference — fabric, print or finishing close-up' },
  modelo: { label: 'Modelo', en: 'MODEL reference — use the same woman (face, body, skin tone, hair); ignore her clothes' },
  ambiente: { label: 'Ambiente', en: 'ENVIRONMENT reference — recreate this room/setting and its mood; ignore any people in it' },
  acessorios: { label: 'Acessórios', en: 'ACCESSORIES reference — include these exact accessories' },
  calcados: { label: 'Calçados', en: 'FOOTWEAR reference — use these exact shoes' },
  estilo: { label: 'Estilo fotográfico', en: 'PHOTOGRAPHIC STYLE reference — match only the lighting, color grading and mood, not the content' },
  produto: { label: 'Produto', en: 'PRODUCT reference — reproduce this product exactly' },
};
const REF_ORDER = Object.keys(REF_ROLES);

const optEn = (group, id) => (id ? MODEL_OPTIONS[group]?.find((x) => x.id === id)?.en : null);
const listEn = (group, ids) => (Array.isArray(ids) ? ids : ids ? [ids] : []).map((id) => optEn(group, id) || id).filter(Boolean);

export function describeModel(m = {}) {
  if (!m) return '';
  const parts = [optEn('age', m.age) || 'adult woman (25+ years old)'];
  const add = (g, k) => { const v = optEn(g, m[k]); if (v) parts.push(v); };
  add('bodyType', 'bodyType'); add('height', 'height');
  parts.push(...listEn('proportions', m.proportions));
  add('skinTone', 'skinTone');
  const hair = [optEn('hairLength', m.hairLength), optEn('hairColor', m.hairColor), optEn('hairStyle', m.hairStyle)].filter(Boolean);
  if (hair.length) parts.push(hair.join(', '));
  add('makeup', 'makeup');
  if (m.extra) parts.push(m.extra);
  return `Model: ${parts.join(', ')}. The model is always an adult woman.`;
}

export function describeEnvironment(env) {
  if (!env) return '';
  const c = env.custom || {};
  const custom = Object.keys(ENV_CUSTOM_FIELDS).filter((k) => c[k]).map((k) => `${k}: ${c[k]}`);
  return `Setting: ${env.description || env.name}${custom.length ? ` (${custom.join('; ')})` : ''}.`;
}

/** Organiza as referências na ordem em que serão enviadas e devolve os rótulos para o prompt. */
export function orderRefs(refs = {}) {
  const list = [];
  for (const role of REF_ORDER) for (const id of (refs[role] || [])) list.push({ id, role });
  for (const [role, ids] of Object.entries(refs)) if (!REF_ROLES[role]) for (const id of ids || []) list.push({ id, role });
  return list;
}

function refsBlock(list, offset = 0) {
  if (!list.length) return '';
  return 'Reference images (in the order provided): ' + list.map((r, i) => `image ${i + 1 + offset} = ${REF_ROLES[r.role]?.en || r.role}`).join('; ') + '.';
}

function locksBlock(locks = {}) {
  const map = {
    modelo: "the model's face, identity, body shape, skin tone and hair",
    roupa: 'the garment exactly (color, cut, fabric, every detail)',
    ambiente: 'the environment, furniture and composition of the background',
    iluminacao: 'the lighting direction, intensity and color temperature',
    pose: 'the pose and body position',
    enquadramento: 'the framing, camera angle and crop',
  };
  const keep = Object.entries(locks).filter(([, v]) => v).map(([k]) => map[k]).filter(Boolean);
  return keep.length ? `KEEP UNCHANGED (locked): ${keep.join('; ')}.` : '';
}

/** Avisos de fidelidade, ex.: vista traseira sem foto das costas. */
export function fidelityWarnings(p) {
  const w = [];
  const refs = p.refs || {};
  const view = p.model?.view;
  const hasClothing = (refs.roupa || []).length + (refs.roupa_costas || []).length > 0;
  if (view === 'costas' && hasClothing && !(refs.roupa_costas || []).length) {
    w.push('Vista de COSTAS sem foto das costas da roupa: a IA vai deduzir a parte traseira — a fidelidade não é garantida. Envie uma foto das costas da peça.');
  }
  if (view === 'lateral' && hasClothing && !(refs.roupa_lateral || []).length && !(refs.roupa_costas || []).length) {
    w.push('Vista LATERAL sem foto lateral/costas da roupa: detalhes laterais podem ser deduzidos.');
  }
  if (!hasClothing && p.product?.name) w.push('Produto sem foto de referência: a IA não tem como copiar a peça fielmente.');
  return w;
}

/** Prompt completo de GERAÇÃO. */
export function buildGenerationPrompt(p) {
  const refList = orderRefs(p.refs);
  const style = PHOTO_STYLES.find((s) => s.id === p.photoStyle) || PHOTO_STYLES[0];
  const m = p.model || {};
  const hasClothing = refList.some((r) => r.role.startsWith('roupa') || r.role === 'produto');

  const shot = [optEn('framing', m.framing), optEn('view', m.view), optEn('pose', m.pose)].filter(Boolean);
  const wear = [];
  if (p.product?.name || p.product?.color) {
    const col = p.product.color;
    wear.push(`She is wearing the product${p.product.name ? ` "${p.product.name}"` : ''}${col ? ` in the color ${col.name}${col.hex ? ` (${col.hex})` : ''}` : ''}${hasClothing ? ', exactly as in the clothing reference' : ''}.`);
    if (col && hasClothing && p.product.recolor) wear.push(`Change ONLY the garment color to ${col.name}${col.hex ? ` (${col.hex})` : ''}, keeping every other detail of the reference identical.`);
  } else if (hasClothing) {
    wear.push('She is wearing the garment from the clothing reference, exactly as shown.');
  }
  if (p.product?.notes) wear.push(`Product notes: ${p.product.notes}.`);
  const feet = optEn('footwear', m.footwear);
  if (feet) wear.push(`Footwear: ${feet}.`);
  const acc = listEn('accessories', m.accessories).filter((x) => x !== 'no accessories');
  if (acc.length) wear.push(`Accessories: ${acc.join(', ')}.`);

  const sections = [
    p.userPrompt ? `Scene request: ${p.userPrompt}` : '',
    refsBlock(refList),
    describeModel(m),
    wear.join(' '),
    shot.length ? `Shot: ${shot.join(', ')}.` : '',
    describeEnvironment(p.environment),
    `Photographic style: ${style.en}. ${BASE_STYLE}`,
    BASE_SKIN,
    BASE_FABRIC,
    hasClothing ? FIDELITY : '',
    locksBlock(p.locks),
    AVOID,
  ];
  return { prompt: sections.filter(Boolean).join('\n'), refList, warnings: fidelityWarnings(p) };
}

// ---------- Ferramentas de edição ----------
export const EDIT_TOOLS = {
  provador: { label: 'Provador virtual', needs: ['roupa'], text: (o) => `Virtual try-on: dress the woman in the source image in the garment from the clothing reference, reproducing it exactly. Keep her face, body, pose, hair, the environment and the lighting unchanged.${o.fit ? ` Fit: ${o.fit}.` : ''}` },
  cor: { label: 'Trocar cor da roupa', text: (o) => `Change ONLY the color of the ${o.target || 'main garment'} to ${o.color || 'the requested color'}${o.hex ? ` (exact hex ${o.hex})` : ''}. Preserve fabric texture, folds, shading, stitching and every construction detail. Do not change anything else.` },
  modelo: { label: 'Trocar modelo', text: (o) => `Replace the woman with a different adult model${o.modelDesc ? `: ${o.modelDesc}` : ' (use the model reference)'}, wearing exactly the same garment with identical fit, in the same pose, framing, environment and lighting.` },
  ambiente: { label: 'Trocar ambiente', text: (o) => `Replace only the background/environment with: ${o.envDesc || 'the environment reference'}. Keep the model, garment, pose and framing exactly the same, and match the new lighting naturally (soft daylight).` },
  acessorios: { label: 'Trocar acessórios', text: (o) => `Change the accessories to: ${o.accessories || 'the accessories reference'}. Keep everything else unchanged.` },
  pose: { label: 'Alterar pose', text: (o) => `Change the model's pose to: ${o.pose || 'a natural relaxed pose'}. Keep the same model, the garment exactly identical, the environment and lighting.` },
  angulo: { label: 'Gerar frente / costas / lateral', text: (o) => `Show the same model wearing the exact same garment from a ${o.view === 'costas' ? 'BACK view (facing away from camera)' : o.view === 'lateral' ? 'SIDE profile view' : 'FRONT view'}, same environment and lighting.${o.view === 'costas' ? ' Use the back clothing reference for the back of the garment; do not invent back details.' : ''}` },
  catalogo: { label: 'Remover modelo (catálogo)', text: (o) => o.mode === 'flatlay' ? 'Remove the model and present the exact same garment as a neat flat lay photographed from above on a clean soft pastel background, every detail identical.' : 'Remove the model and show the exact same garment in ghost-mannequin (invisible mannequin) style on a clean pure white background, e-commerce catalog photo, every detail identical.' },
  remover: { label: 'Remover objeto', text: (o) => `Remove ${o.object || 'the selected object'} completely and fill the area naturally, matching surrounding textures and lighting. Change nothing else.` },
  substituir: { label: 'Substituir objeto', text: (o) => `Replace ${o.object || 'the selected object'} with ${o.replacement || 'the requested object'}, matching perspective, scale and lighting. Change nothing else.` },
  local: { label: 'Edição localizada (área)', text: (o) => `Inside the selected area only: ${o.instructions || 'improve naturally'}. Keep everything outside the area exactly the same.` },
  ampliar: { label: 'Ampliar resolução', text: () => 'Re-render this exact photo at higher resolution with fine natural detail: same composition, same pixels content, sharper fabric texture and skin texture. Change nothing.' },
  anatomia: { label: 'Corrigir anatomia', text: (o) => `Fix anatomical errors naturally${o.instructions ? ` (${o.instructions})` : ' (hands, fingers, arms, legs, feet, neck proportions)'}. Keep the model, garment, pose, environment and lighting exactly the same.` },
  embalado: { label: 'Produto embalado', text: (o) => `Create a product photo of the exact same garment neatly folded ${o.packaging || 'inside an elegant pastel pink gift box with tissue paper'}, on a soft light surface with natural daylight, e-commerce style.` },
  video: { label: 'Preparar para vídeo', text: (o) => `Prepare this image as the first frame for an AI video: same model, same garment exactly, clean uncluttered composition in vertical 9:16, natural relaxed starting pose with space around the body for movement, no motion blur, consistent soft daylight.${o.instructions ? ` ${o.instructions}` : ''}` },
  fundo: { label: 'Tirar fundo', text: () => 'Remove the background.' },
  livre: { label: 'Edição livre', text: (o) => o.instructions || 'Improve the photo naturally.' },
};

/** Prompt de EDIÇÃO: a imagem de origem é sempre a imagem 1. */
export function buildEditPrompt(p) {
  const tool = EDIT_TOOLS[p.tool] || EDIT_TOOLS.livre;
  const refList = orderRefs(p.refs);
  const o = p.toolOptions || {};
  const hasClothing = refList.some((r) => r.role.startsWith('roupa')) || ['cor', 'catalogo', 'embalado', 'angulo', 'provador'].includes(p.tool);
  const sections = [
    'Edit the SOURCE photo (image 1).',
    refsBlock(refList, 1),
    tool.text(o),
    p.mask ? 'Only modify the masked/selected region; everything else must stay pixel-identical.' : '',
    p.userPrompt ? `Additional instructions: ${p.userPrompt}` : '',
    locksBlock(p.locks),
    `Keep the photographic style: ${BASE_STYLE}`,
    hasClothing ? FIDELITY : '',
    AVOID,
  ];
  const warnings = [];
  if (p.tool === 'angulo' && o.view === 'costas' && !(p.refs?.roupa_costas || []).length) {
    warnings.push('Vista de COSTAS sem foto das costas da roupa: a parte traseira será deduzida pela IA e pode não ser fiel.');
  }
  if (tool.needs?.includes('roupa') && !(p.refs?.roupa || []).length) warnings.push('Provador virtual sem foto da roupa: envie a referência da peça.');
  return { prompt: sections.filter(Boolean).join('\n'), refList, warnings };
}
