// Primeira abertura: textos da loja e produtos de EXEMPLO como rascunho (não aparecem para clientes).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { newId, now } from './db.js';

const EXEMPLOS = [
  { title: 'Pack Ambientes Claros', subtitle: '40 prompts de quartos e closets claros com porcelanato', category: 'Prompts de ambiente', price: 2790, promo: 1990, c: ['#FCE1EC', '#F6EBDD'], emoji: '🌸', featured: true,
    description: '40 prompts prontos para criar ambientes claros e delicados no ChatGPT ou no Gemini.\n\n• quartos com cabeceira estofada, boiserie e janela com cortina\n• closets, penteadeiras e cantinhos com flores\n• sempre com piso de porcelanato e luz natural\n• versões em português e em inglês\n\nVocê recebe um arquivo ZIP com os prompts em PDF e em texto para copiar.' },
  { title: 'Kit Provador TikTok Shop', subtitle: 'Roteiros e movimentos que vendem roupa feminina', category: 'Roteiros', price: 3790, c: ['#ECE3FB', '#FCE1EC'], emoji: '🎀', featured: true,
    description: 'Roteiros de vídeo de provador para TikTok Shop: gancho do pacote, sequência de movimentos, falas curtas e chamada para o carrinho.\n\n• 30 roteiros por tipo de peça (conjunto, vestido, calça, alfaiataria…)\n• banco de ganchos para os 3 primeiros segundos\n• checklist de edição' },
  { title: 'Modelos IA Naturais', subtitle: 'Prompts de modelos com pele real e luz de janela', category: 'Prompts de modelo', price: 2490, c: ['#E3F4EB', '#FCE1EC'], emoji: '💁‍♀️',
    description: 'Prompts para gerar modelos realistas e naturais, sem cara de plástico, para fotos de moda.\n\n• tipos de corpo, tons de pele e cabelos variados\n• enquadramento do pescoço para baixo e corpo inteiro\n• regras de fidelidade para a roupa sair igual à original' },
  { title: 'Planner da Afiliada', subtitle: 'Organize vídeos, metas e ganhos da semana', category: 'Organização', price: 0, c: ['#FFF1C9', '#FCE1EC'], emoji: '🗓️',
    description: 'Planner gratuito para imprimir ou usar no tablet: calendário de postagens, metas do mês e controle de ganhos por conta.' },
];

export function seed({ db, settings, dirs }) {
  if (settings.get('seeded')) return;
  const defaults = {
    store_name: 'Lumi Store', tagline: 'Prompts, roteiros e kits para criadoras de moda que vendem no TikTok Shop',
    about: 'Materiais digitais criados por quem vive de moda feminina no TikTok Shop. Tudo pensado para você criar fotos e vídeos lindos e vender mais.',
    instagram: '', whatsapp: '', contact_email: '', download_limit: '20',
  };
  for (const [k, v] of Object.entries(defaults)) if (settings.get(k) == null) settings.set(k, v);
  let i = 0;
  for (const e of EXEMPLOS) {
    const id = newId('pr_');
    const cover = id + '.webp';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${e.c[0]}"/><stop offset="1" stop-color="${e.c[1]}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="600" cy="640" r="260" fill="#fff" opacity=".55"/><text x="600" y="720" font-size="220" text-anchor="middle">${e.emoji}</text></svg>`;
    sharp(Buffer.from(svg)).webp({ quality: 86 }).toFile(path.join(dirs.media, cover)).catch(() => {});
    db.insert('products', {
      id, slug: e.title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      title: e.title, subtitle: e.subtitle, description: e.description, category: e.category, price_cents: e.price, promo_cents: e.promo || null,
      cover: '/midia/' + cover, version: '1.0', published: false, featured: !!e.featured, sort: i++, created_at: now(), updated_at: now(),
    });
  }
  settings.set('seeded', '1');
}
