// Opções de personalização. "label" aparece na interface (pt-BR); "en" vai para o prompt
// (os modelos de imagem respondem melhor a descrições em inglês).
const o = (id, label, en) => ({ id, label, en });

export const MODEL_OPTIONS = {
  bodyType: [
    o('magra', 'Magra', 'slim natural build'),
    o('esguia', 'Esguia / alongada', 'slender, long-limbed build'),
    o('atletica', 'Atlética', 'toned athletic build'),
    o('media', 'Média', 'average natural build'),
    o('curvilinea', 'Curvilínea', 'curvy hourglass figure'),
    o('plus', 'Plus size', 'plus-size curvy figure, realistic proportions'),
    o('mignon', 'Mignon', 'petite build'),
  ],
  height: [
    o('baixa', 'Baixa (até 1,58 m)', 'petite height, around 1.55 m'),
    o('media', 'Média (1,60–1,68 m)', 'average height, around 1.65 m'),
    o('alta', 'Alta (1,70–1,78 m)', 'tall, around 1.75 m'),
    o('muito_alta', 'Muito alta (1,80 m+)', 'very tall model height, around 1.80 m'),
  ],
  proportions: [
    o('equilibradas', 'Equilibradas', 'balanced natural proportions'),
    o('pernas_longas', 'Pernas longas', 'long legs'),
    o('quadril_largo', 'Quadril largo', 'wider hips'),
    o('busto_pequeno', 'Busto pequeno', 'small bust'),
    o('busto_grande', 'Busto farto', 'fuller bust'),
    o('cintura_fina', 'Cintura fina', 'defined narrow waist'),
  ],
  skinTone: [
    o('muito_clara', 'Muito clara', 'very fair porcelain skin'),
    o('clara', 'Clara', 'fair light skin'),
    o('clara_quente', 'Clara dourada', 'light skin with warm golden undertone'),
    o('morena_clara', 'Morena clara', 'light tan olive skin'),
    o('morena', 'Morena', 'medium tan brown skin'),
    o('parda', 'Parda / jambo', 'warm medium-deep brown skin'),
    o('negra', 'Negra', 'deep brown skin'),
    o('retinta', 'Retinta', 'very deep ebony skin'),
    o('asiatica', 'Asiática clara', 'light East Asian skin tone'),
  ],
  hairColor: [
    o('preto', 'Preto', 'black hair'), o('castanho_escuro', 'Castanho escuro', 'dark brown hair'),
    o('castanho', 'Castanho', 'brown hair'), o('castanho_claro', 'Castanho claro', 'light brown hair'),
    o('mel', 'Mel / iluminado', 'honey brown balayage hair'), o('loiro', 'Loiro', 'natural blonde hair'),
    o('loiro_platinado', 'Loiro platinado', 'platinum blonde hair'), o('ruivo', 'Ruivo', 'natural red copper hair'),
    o('rosa_pastel', 'Rosa pastel', 'pastel pink hair'),
  ],
  hairLength: [
    o('curto', 'Curto / pixie', 'short pixie hair'), o('chanel', 'Chanel', 'chin-length bob'),
    o('ombro', 'Na altura do ombro', 'shoulder-length hair'), o('medio', 'Médio', 'mid-back length hair'),
    o('longo', 'Longo', 'long hair'), o('muito_longo', 'Muito longo', 'very long waist-length hair'),
  ],
  hairStyle: [
    o('liso', 'Liso solto', 'straight loose hair'), o('ondulado', 'Ondulado natural', 'soft natural waves'),
    o('cacheado', 'Cacheado', 'defined natural curls'), o('crespo', 'Crespo / afro', 'natural afro-textured hair'),
    o('coque', 'Coque despojado', 'messy low bun'), o('rabo', 'Rabo de cavalo', 'sleek ponytail'),
    o('tranca', 'Trança', 'loose braid'), o('presilha', 'Meio preso com presilha', 'half-up hair with a claw clip'),
  ],
  makeup: [
    o('nenhuma', 'Sem maquiagem', 'no makeup, bare natural skin'),
    o('imperceptivel', 'Praticamente imperceptível', 'barely-there no-makeup makeup'),
    o('leve', 'Leve / glow', 'light fresh dewy makeup with natural glow'),
    o('rosada', 'Rosada delicada', 'soft rosy blush and tinted lip balm'),
    o('marcante', 'Marcante', 'defined elegant makeup'),
  ],
  pose: [
    o('em_pe_natural', 'Em pé natural', 'standing naturally, relaxed posture, weight on one leg'),
    o('mao_cintura', 'Mão na cintura', 'standing with one hand resting on the waist'),
    o('andando', 'Caminhando', 'mid-step walking naturally'),
    o('sentada_cama', 'Sentada na cama', 'sitting casually on the edge of the bed'),
    o('sentada_poltrona', 'Sentada na poltrona', 'sitting relaxed in an armchair'),
    o('espelho', 'Selfie no espelho', 'taking a mirror selfie with a phone, phone partially covering nothing of the garment'),
    o('ajeitando_roupa', 'Ajeitando a roupa', 'gently adjusting the garment with her hands'),
    o('maos_cabelo', 'Mãos no cabelo', 'touching her hair softly'),
    o('olhando_janela', 'Olhando pela janela', 'looking out the window, soft profile'),
    o('encostada', 'Encostada na parede', 'leaning casually against the wall'),
    o('girando', 'Girando (movimento)', 'twirling lightly, fabric in gentle motion'),
    o('detalhe_maos', 'Detalhe das mãos no tecido', 'hands gliding over the fabric showing texture'),
  ],
  framing: [
    o('pescoco', 'Do pescoço para baixo', 'framed from the neck down, face not visible, crop just below the chin line at the neck'),
    o('queixo', 'Do queixo para baixo', 'framed from the chin down, only lips and chin visible at the top edge'),
    o('corpo_inteiro', 'Corpo inteiro', 'full body shot from head to toe, feet visible'),
    o('meio_corpo', 'Meio corpo', 'medium shot from the waist up'),
    o('tres_quartos', 'Três quartos', 'three-quarter shot from head to knees'),
    o('detalhe', 'Detalhe da peça', 'close-up detail shot of the garment fabric and finishing'),
  ],
  view: [
    o('frente', 'Frente', 'front view facing the camera'),
    o('costas', 'Costas', 'back view, model facing away from the camera showing the back of the garment'),
    o('lateral', 'Lateral', 'side profile view showing the garment silhouette from the side'),
    o('tres_quartos', '3/4 (diagonal)', 'three-quarter angle view'),
  ],
  footwear: [
    o('descalca', 'Descalça', 'barefoot'), o('tenis_branco', 'Tênis branco', 'clean white sneakers'),
    o('sandalia_rasteira', 'Rasteirinha', 'minimal flat sandals'), o('sandalia_salto', 'Sandália de salto', 'delicate strappy heeled sandals'),
    o('scarpin', 'Scarpin nude', 'nude pointed pumps'), o('mule', 'Mule', 'elegant mules'),
    o('bota', 'Bota cano curto', 'ankle boots'), o('pantufa', 'Pantufa', 'soft fluffy slippers'),
    o('mocassim', 'Mocassim', 'loafers'),
  ],
  accessories: [
    o('nenhum', 'Nenhum', 'no accessories'), o('brinco_perola', 'Brinco de pérola', 'small pearl earrings'),
    o('colar_fino', 'Colar fino dourado', 'thin delicate gold necklace'), o('bolsa_mao', 'Bolsa de mão', 'small structured handbag'),
    o('bolsa_ombro', 'Bolsa de ombro', 'shoulder bag'), o('oculos', 'Óculos de sol', 'sunglasses'),
    o('relogio', 'Relógio delicado', 'delicate wristwatch'), o('laco', 'Laço no cabelo', 'satin hair bow'),
    o('anel', 'Anéis finos', 'thin stacked rings'), o('xicara', 'Xícara de café', 'holding a ceramic coffee cup'),
  ],
  age: [
    o('20s', '25–29 anos', 'adult woman in her late twenties'),
    o('30s', '30–39 anos', 'adult woman in her thirties'),
    o('40s', '40–49 anos', 'adult woman in her forties'),
    o('50s', '50+ anos', 'elegant mature adult woman in her fifties'),
  ],
};

export const PHOTO_STYLES = [
  { id: 'light_airy', label: 'Light & Airy (padrão)', en: 'light and airy photography, bright, clean and fresh' },
  { id: 'daylight', label: 'Luz do dia natural', en: 'natural daylight photography, true-to-life colors' },
  { id: 'pastel', label: 'Pastel suave', en: 'soft pastel photography, delicate muted pastel palette' },
  { id: 'iphone', label: 'Foto de iPhone casual', en: 'candid lifestyle photo shot on iPhone, authentic UGC feel' },
  { id: 'editorial', label: 'Editorial clean', en: 'clean minimal fashion editorial, refined composition' },
  { id: 'golden', label: 'Fim de tarde suave', en: 'soft late afternoon window light, gentle warmth but neutral white balance' },
  { id: 'catalogo', label: 'Catálogo e-commerce', en: 'professional e-commerce catalog photography, evenly lit, product-focused' },
];

export const QUALITY = [
  { id: 'baixa', label: 'Rascunho (mais barato)' },
  { id: 'media', label: 'Média' },
  { id: 'alta', label: 'Alta (recomendado)' },
];

export const RESOLUTIONS = ['1K', '2K', '4K'];

export const ENV_CUSTOM_FIELDS = {
  furniture: 'Móveis', decor: 'Decoração', curtains: 'Cortinas', floor: 'Piso',
  rug: 'Tapete', lighting: 'Iluminação', palette: 'Paleta de cores',
};
