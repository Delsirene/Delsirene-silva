// Biblioteca de ambientes pré-prontos. Cada um vira um "ambiente salvo" no primeiro início do app,
// e pode ser personalizado, duplicado ou favoritado. Assim você não precisa escrever prompts enormes.
const e = (id, category, name, description, custom = {}) => ({ id, category, name, description, custom });

export const ENV_CATEGORIES = {
  quarto: 'Quartos', closet: 'Closets', sala: 'Salas', hotel: 'Hotéis', boutique: 'Boutiques',
  estudio: 'Estúdios', externo: 'Externos', banheiro: 'Banheiros', cozinha: 'Cozinhas',
};

export const BUILTIN_ENVIRONMENTS = [
  // Quartos
  e('q_rosa_manha', 'quarto', 'Quarto rosa-bebê de manhã', 'bright feminine bedroom in the morning, large window with sheer white linen curtains, upholstered bed with white and blush pink bedding, light oak floor, soft pastel pink walls', { lighting: 'soft morning daylight through sheer curtains', palette: 'white, blush pink, light oak' }),
  e('q_bege_minimal', 'quarto', 'Quarto bege minimalista', 'minimalist Scandinavian bedroom, warm beige and off-white tones, low linen bed, boucle armchair, light wood floor, big window', { palette: 'beige, cream, off-white' }),
  e('q_lavanda', 'quarto', 'Quarto lavanda delicado', 'delicate bedroom with soft lavender walls, white wainscoting, white bedding with lilac throw, floor-length sheer curtains, small vase of fresh flowers', { palette: 'lavender, white, lilac' }),
  e('q_parisiense', 'quarto', 'Quarto parisiense', 'Parisian apartment bedroom, white walls with ornate moldings, herringbone wood floor, tall French windows, marble fireplace, gold mirror', { floor: 'herringbone oak parquet' }),
  e('q_kawaii', 'quarto', 'Quarto kawaii fofo', 'cute kawaii bedroom, pastel pink and mint decor, plush toys on the bed, cloud-shaped mirror, fairy string lights off, bright daylight', { decor: 'plush toys, cloud mirror, pastel pillows' }),
  e('q_branco_luxo', 'quarto', 'Quarto branco luxuoso', 'luxurious all-white bedroom, tufted headboard, crisp white bedding, cream rug, crystal pendant lamp, floor-to-ceiling window'),
  e('q_boho', 'quarto', 'Quarto boho claro', 'light boho bedroom, rattan headboard, white linen bedding, pampas grass in a vase, jute rug, plants, sunlight'),
  // Closets
  e('c_closet_rosa', 'closet', 'Closet rosa com espelho', 'elegant walk-in closet with blush pink cabinetry, glass doors, organized clothes on hangers, large full-length mirror, soft ceiling lights and daylight'),
  e('c_closet_branco', 'closet', 'Closet branco iluminado', 'bright white walk-in closet, open shelves with folded clothes and bags, island with drawers, light wood floor, natural light'),
  e('c_penteadeira', 'closet', 'Penteadeira com espelho', 'feminine vanity corner with round mirror, white vanity table, pastel accessories, velvet stool, window light'),
  // Salas
  e('s_sala_clara', 'sala', 'Sala de estar clara', 'bright living room, cream boucle sofa, light oak coffee table, white walls, big windows with sheer curtains, minimal decor'),
  e('s_sala_rosa', 'sala', 'Sala com sofá rosa', 'airy living room with dusty pink velvet sofa, marble side table, arched mirror, white walls, plants'),
  e('s_varanda', 'sala', 'Varanda gourmet clara', 'bright apartment balcony with white rattan chairs, plants, light wood deck, city view softly blurred'),
  e('s_escada', 'sala', 'Escada clara de casa', 'modern bright house staircase with light wood steps and white walls, daylight from a skylight'),
  // Hotéis
  e('h_suite', 'hotel', 'Suíte de hotel 5 estrelas', 'five-star hotel suite, king bed with white linens, neutral beige palette, floor-to-ceiling windows, soft daylight, elegant lamps'),
  e('h_lobby', 'hotel', 'Lobby de hotel boutique', 'boutique hotel lobby, marble floor, velvet armchairs in pastel tones, brass details, large plants'),
  e('h_resort', 'hotel', 'Resort à beira-mar', 'luxury beach resort room with white curtains moving in the breeze, ocean view through open doors, white and sand tones'),
  // Boutiques
  e('b_loja_rosa', 'boutique', 'Boutique rosa', 'chic fashion boutique with pastel pink walls, gold clothing racks, arched mirrors, terrazzo floor, bright even lighting'),
  e('b_provador', 'boutique', 'Provador de loja', 'elegant boutique fitting room with velvet curtain in blush pink, large mirror, soft lighting, small pouf'),
  e('b_showroom', 'boutique', 'Showroom minimalista', 'minimalist fashion showroom, white walls, concrete floor, few clothing racks, large windows'),
  // Estúdios
  e('e_fundo_branco', 'estudio', 'Estúdio fundo branco', 'professional photo studio with seamless white backdrop, soft even diffused lighting, subtle floor shadow'),
  e('e_fundo_rosa', 'estudio', 'Estúdio fundo rosa pastel', 'photo studio with seamless pastel pink backdrop, soft diffused light'),
  e('e_fundo_bege', 'estudio', 'Estúdio fundo bege', 'photo studio with warm beige seamless paper backdrop, soft window-like key light'),
  e('e_fundo_lavanda', 'estudio', 'Estúdio fundo lavanda', 'photo studio with soft lavender seamless backdrop, airy diffused light'),
  e('e_cenario_arco', 'estudio', 'Cenário com arco', 'studio set with a pastel arch wall, white podium, dried flowers, soft light'),
  // Externos
  e('x_jardim', 'externo', 'Jardim florido', 'lush garden with white and pink flowers, soft overcast daylight, gravel path'),
  e('x_rua_europa', 'externo', 'Rua europeia', 'charming European street with cream buildings, flower boxes on windows, cobblestones, soft daylight'),
  e('x_praia', 'externo', 'Praia ao amanhecer', 'calm beach at early morning, soft pastel sky, light sand, gentle waves'),
  e('x_cafeteria', 'externo', 'Cafeteria charmosa', 'charming bright café with marble tables, pastel chairs, pastries display, big windows'),
  e('x_campo', 'externo', 'Campo de lavanda', 'lavender field at soft daylight, gentle hills in the background'),
  e('x_piscina', 'externo', 'Casa com piscina', 'modern white house with pool, sun loungers, palm shadows, bright daylight'),
  // Banheiro / cozinha
  e('bn_marmore', 'banheiro', 'Banheiro de mármore', 'bright bathroom with white marble, freestanding tub, round mirror, fluffy towels, window light'),
  e('cz_clara', 'cozinha', 'Cozinha clara', 'bright modern kitchen, white cabinets, light wood countertop, fresh flowers, natural morning light'),
];

// Elementos para "Criar ambiente inédito" (combinação aleatória coerente).
export const ENV_ELEMENTS = {
  base: [
    ['quarto', 'bright bedroom'], ['quarto', 'serene master bedroom'], ['closet', 'walk-in closet'],
    ['sala', 'airy living room'], ['hotel', 'boutique hotel suite'], ['boutique', 'chic fashion boutique'],
    ['estudio', 'minimal photo studio set'], ['sala', 'sunlit reading nook'], ['quarto', 'loft bedroom'],
  ],
  style: ['Scandinavian', 'Parisian', 'Japandi', 'modern coastal', 'soft modern minimalist', 'neoclassical', 'light boho', 'kawaii pastel', 'quiet luxury'],
  palette: ['blush pink and cream', 'lavender and white', 'beige and off-white', 'sage green and ivory', 'powder blue and white', 'peach and sand', 'butter yellow and white', 'mint and cream'],
  furniture: ['boucle armchair', 'upholstered headboard', 'rattan chair', 'velvet chaise longue', 'marble side table', 'arched full-length mirror', 'white vanity table', 'linen sofa', 'gold clothing rack'],
  decor: ['fresh peonies in a vase', 'pampas grass', 'stack of books', 'ceramic vases', 'framed abstract pastel art', 'small olive tree', 'satin pillows', 'candles'],
  curtains: ['sheer white linen curtains', 'floor-length cream curtains', 'pale pink voile curtains', 'no curtains, bare tall windows'],
  floor: ['light oak floor', 'herringbone parquet', 'white marble floor', 'pale terrazzo', 'whitewashed wood planks'],
  rug: ['cream wool rug', 'round shaggy white rug', 'jute rug', 'pastel abstract rug', 'no rug'],
  lighting: ['soft morning daylight through large windows', 'bright diffused overcast daylight', 'gentle afternoon window light', 'airy skylight daylight'],
};

export function randomEnvironment(rng = Math.random, lockCategory) {
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  let bases = ENV_ELEMENTS.base;
  if (lockCategory) bases = bases.filter(([c]) => c === lockCategory).concat([]) ;
  if (!bases.length) bases = ENV_ELEMENTS.base;
  const [category, base] = pick(bases);
  const style = pick(ENV_ELEMENTS.style);
  const custom = {
    palette: pick(ENV_ELEMENTS.palette), furniture: pick(ENV_ELEMENTS.furniture), decor: pick(ENV_ELEMENTS.decor),
    curtains: pick(ENV_ELEMENTS.curtains), floor: pick(ENV_ELEMENTS.floor), rug: pick(ENV_ELEMENTS.rug), lighting: pick(ENV_ELEMENTS.lighting),
  };
  return {
    category,
    name: `Inédito · ${style} ${ENV_CATEGORIES[category]?.toLowerCase().replace(/s$/, '') || ''}`.trim(),
    description: `${style} ${base}, authentic and sophisticated residential feel`,
    custom,
  };
}
