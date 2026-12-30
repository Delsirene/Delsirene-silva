// Lumi Store: vitrine, produto, carrinho, conta da cliente e pedidos. O painel fica em admin.js.
import { renderAdmin } from './admin.js';

export const $ = (s, r = document) => r.querySelector(s);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (c) => BRL.format((c || 0) / 100);
export const fmtDate = (s) => (s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
export function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3200); }
export async function api(method, url, body) {
  const isForm = body instanceof FormData;
  const r = await fetch(url, { method, credentials: 'same-origin', headers: body && !isForm ? { 'content-type': 'application/json' } : {}, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  const data = (r.headers.get('content-type') || '').includes('json') ? await r.json() : {};
  if (!r.ok) throw Object.assign(new Error(data.error || 'Algo deu errado.'), { status: r.status });
  return data;
}
const price = (p) => (p.promo_cents && p.promo_cents < p.price_cents ? p.promo_cents : p.price_cents);
export const priceTag = (p) => {
  const v = price(p);
  if (!v) return '<span class="price free">Grátis</span>';
  return '<span class="price">' + (v < p.price_cents ? '<s>' + money(p.price_cents) + '</s>' : '') + money(v) + '</span>';
};

// ---------- estado ----------
export const S = { store: null, user: null };
const cart = {
  get() { try { return JSON.parse(localStorage.getItem('lumi.cart') || '[]'); } catch { return []; } },
  set(v) { try { localStorage.setItem('lumi.cart', JSON.stringify(v)); } catch { /* ok */ } updateCount(); },
  add(id) { const c = this.get(); if (!c.includes(id)) c.push(id); this.set(c); },
  remove(id) { this.set(this.get().filter((x) => x !== id)); },
};
function updateCount() { const n = cart.get().length; const el = $('#cartCount'); el.textContent = n; el.hidden = !n; }
async function loadStore() {
  S.store = await api('GET', '/api/store');
  S.user = S.store.user;
  document.title = S.store.name || 'Lumi Store';
  $('#storeName').textContent = S.store.name || 'Lumi Store';
  $('#nav').innerHTML = '<a href="#/" data-n="">Início</a><a href="#/loja" data-n="loja">Produtos</a><a href="#/ajuda" data-n="ajuda">Ajuda</a>' + (S.user?.role === 'admin' ? '<a href="#/admin" data-n="admin">Painel ✨</a>' : '');
  const links = [S.store.instagram && `<a href="https://instagram.com/${esc(S.store.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">Instagram</a>`, S.store.whatsapp && `<a href="https://wa.me/${esc(S.store.whatsapp.replace(/\D/g, ''))}" target="_blank" rel="noopener">WhatsApp</a>`, S.store.email && `<a href="mailto:${esc(S.store.email)}">${esc(S.store.email)}</a>`].filter(Boolean);
  $('#foot').innerHTML = '<span>© ' + new Date().getFullYear() + ' ' + esc(S.store.name) + ' · produtos digitais</span><span class="row">' + links.join(' · ') + '<a href="#/ajuda">Ajuda e trocas</a></span>';
  updateCount();
}

// ---------- telas ----------
const prodCard = (p) => '<a class="prod" href="#/p/' + esc(p.slug) + '"><div class="cv">' + (p.cover ? '<img src="' + esc(p.cover) + '" alt="" loading="lazy">' : '') +
  (!p.published ? '<span class="tag draft">rascunho</span>' : p.promo_cents && p.promo_cents < p.price_cents ? '<span class="tag">−' + Math.round(100 - p.promo_cents / p.price_cents * 100) + '%</span>' : !price(p) ? '<span class="tag">grátis</span>' : '') +
  '</div><div class="bd"><b>' + esc(p.title) + '</b><small>' + esc(p.subtitle || '') + '</small><div style="margin-top:auto;padding-top:6px">' + priceTag(p) + '</div></div></a>';

async function vHome(root) {
  const admin = S.user?.role === 'admin';
  const { products } = await api('GET', '/api/products' + (admin ? '?drafts=1' : ''));
  const destaque = products.filter((p) => p.featured).slice(0, 8);
  const covers = products.filter((p) => p.cover).slice(0, 3);
  root.innerHTML =
    '<section class="hero"><svg class="petals" id="petals" aria-hidden="true"></svg><div class="wrap"><div><h1>' + esc(S.store.name) + '</h1><p class="lead">' + esc(S.store.tagline || '') + '</p>' +
    '<div class="row"><a class="btn main" href="#/loja">Ver produtos ✿</a><a class="btn ghost" href="#/ajuda">Como funciona</a></div>' +
    '<p class="muted" style="margin-top:16px;font-size:14px">💳 Pix ou cartão · ⚡ download na hora · 💗 acesso para sempre na sua conta</p></div>' +
    '<div class="covers">' + covers.map((p) => '<img src="' + esc(p.cover) + '" alt="">').join('') + '</div></div></section>' +
    (admin && !products.some((p) => p.published) ? '<div class="wrap" style="margin-top:20px"><div class="warn">✨ Sua loja ainda não tem produtos publicados. Os produtos que você vê são <b>exemplos em rascunho</b> (só você vê). Edite e publique no <a href="#/admin/produtos">Painel</a>.</div></div>' : '') +
    '<section class="sec"><div class="wrap"><div class="row" style="justify-content:space-between;margin-bottom:16px"><h2 style="margin:0">' + (destaque.length ? 'Destaques' : 'Produtos') + '</h2><a class="btn sm ghost" href="#/loja">Ver todos</a></div>' +
    ((destaque.length ? destaque : products.slice(0, 8)).length ? '<div class="prods">' + (destaque.length ? destaque : products.slice(0, 8)).map(prodCard).join('') + '</div>' : '<div class="empty"><div class="e">🌷</div>Novidades chegando em breve.</div>') + '</div></section>' +
    '<section class="sec" style="background:var(--soft2)"><div class="wrap"><h2>Como funciona</h2><div class="steps">' +
    [['Escolha', 'Veja os detalhes de cada produto e coloque no carrinho.'], ['Pague com Pix ou cartão', 'Pagamento seguro pelo Mercado Pago. Pix é confirmado em segundos.'], ['Baixe na hora', 'O arquivo fica em Minhas compras para baixar quando quiser, inclusive as atualizações.']]
      .map(([t, d], i) => '<div class="step"><div class="n">' + (i + 1) + '</div><h3>' + t + '</h3><p class="muted">' + d + '</p></div>').join('') + '</div></div></section>' +
    (S.store.about ? '<section class="sec"><div class="wrap center" style="max-width:720px;text-align:center"><h2>Sobre a loja</h2><p class="muted" style="font-size:18px">' + esc(S.store.about) + '</p></div></section>' : '');
  petals();
}
async function vLoja(root, q) {
  const admin = S.user?.role === 'admin';
  const qs = new URLSearchParams({ ...(q.cat ? { cat: q.cat } : {}), ...(q.q ? { q: q.q } : {}), ...(admin ? { drafts: 1 } : {}) });
  const { products } = await api('GET', '/api/products?' + qs);
  const cats = S.store.categories;
  root.innerHTML = '<section class="sec"><div class="wrap"><h1>Produtos</h1><div class="row" style="margin-bottom:18px"><input id="busca" placeholder="🔍 Buscar…" value="' + esc(q.q || '') + '" style="flex:1 1 220px;max-width:360px">' +
    '<a class="chip' + (!q.cat ? ' on' : '') + '" href="#/loja">Todos</a>' + cats.map((c) => '<a class="chip' + (q.cat === c.name ? ' on' : '') + '" href="#/loja?cat=' + encodeURIComponent(c.name) + '">' + esc(c.name) + '</a>').join('') + '</div>' +
    (products.length ? '<div class="prods">' + products.map(prodCard).join('') + '</div>' : '<div class="empty"><div class="e">🔎</div>Nenhum produto encontrado.</div>') + '</div></section>';
  $('#busca').addEventListener('change', (e) => { location.hash = '#/loja?' + new URLSearchParams({ ...(q.cat ? { cat: q.cat } : {}), q: e.target.value }); });
}
async function vProduto(root, slug) {
  let p;
  try { ({ product: p } = await api('GET', '/api/products/' + encodeURIComponent(slug))); } catch { root.innerHTML = '<div class="empty"><div class="e">🥺</div>Produto não encontrado. <a href="#/loja">Ver produtos</a></div>'; return; }
  const noCart = cart.get().includes(p.id);
  const bullets = (p.description || '').split('\n').filter((l) => /^\s*[•\-*]/.test(l)).map((l) => l.replace(/^\s*[•\-*]\s*/, ''));
  const texto = (p.description || '').split('\n').filter((l) => !/^\s*[•\-*]/.test(l)).join('\n').trim();
  root.innerHTML = '<section class="sec"><div class="wrap"><p class="muted"><a href="#/loja">Produtos</a>' + (p.category ? ' · ' + esc(p.category) : '') + '</p><div class="pp">' +
    '<div class="cover">' + (p.cover ? '<img src="' + esc(p.cover) + '" alt="' + esc(p.title) + '">' : '') + '</div>' +
    '<div class="buy">' + (!p.published ? '<div class="warn" style="margin-bottom:12px">Rascunho: só você vê este produto.</div>' : '') + '<h1>' + esc(p.title) + '</h1><p class="muted" style="font-size:18px">' + esc(p.subtitle || '') + '</p>' +
    '<div style="margin:14px 0">' + priceTag(p) + '</div>' +
    '<div class="row"><button class="btn main" data-buy="' + p.id + '"' + (!p.published ? ' disabled' : '') + '>' + (price(p) ? 'Comprar agora' : 'Pegar grátis') + '</button><button class="btn ghost" data-cart="' + p.id + '"' + (!p.published ? ' disabled' : '') + '>' + (noCart ? 'No carrinho ✓' : 'Colocar no carrinho') + '</button></div>' +
    '<ul class="ok-list"><li>Arquivo digital (' + esc(p.file_name?.toLowerCase().endsWith('.pdf') ? 'PDF' : 'ZIP') + '), nada é enviado pelo correio</li><li>Download na hora, direto em Minhas compras</li><li>Pague com Pix, cartão ou boleto pelo Mercado Pago</li>' + (p.version ? '<li>Versão ' + esc(p.version) + ' · atualizações grátis</li>' : '') + '</ul>' +
    (texto ? '<div class="desc">' + esc(texto) + '</div>' : '') + (bullets.length ? '<h3 style="margin-top:18px">O que vem no pack</h3><ul class="ok-list">' + bullets.map((b) => '<li>' + esc(b) + '</li>').join('') + '</ul>' : '') +
    '</div></div></div></section>';
}
async function vCarrinho(root) {
  const ids = cart.get();
  if (!ids.length) { root.innerHTML = '<div class="wrap empty"><div class="e">🛍️</div>Seu carrinho está vazio.<p><a class="btn main" href="#/loja" style="margin-top:14px">Ver produtos</a></p></div>'; return; }
  const all = (await api('GET', '/api/products')).products;
  const items = ids.map((id) => all.find((p) => p.id === id)).filter(Boolean);
  if (items.length !== ids.length) cart.set(items.map((p) => p.id));
  let cupom = '', resumo = null;
  const draw = () => {
    const sub = items.reduce((a, p) => a + price(p), 0);
    root.innerHTML = '<section class="sec"><div class="wrap center" style="max-width:640px"><h1>Carrinho</h1><div class="card">' +
      items.map((p) => '<div class="line"><img src="' + esc(p.cover || '') + '" alt=""><div><b>' + esc(p.title) + '</b><br><button class="btn sm ghost" data-rm="' + p.id + '" style="margin-top:6px">Remover</button></div>' + priceTag(p) + '</div>').join('') +
      '<div class="row" style="margin-top:14px;flex-wrap:nowrap"><input id="cupom" placeholder="Cupom de desconto" value="' + esc(cupom) + '"><button class="btn ghost" data-act="cupom">Aplicar</button></div>' +
      (resumo?.discount ? '<div class="total"><span class="muted">Desconto (' + esc(resumo.coupon) + ')</span><b style="color:var(--ok)">− ' + money(resumo.discount) + '</b></div>' : '') +
      '<div class="total"><span>Total</span><span class="price">' + money(resumo ? resumo.total : sub) + '</span></div>' +
      '<button class="btn main" style="width:100%;margin-top:16px" data-act="finalizar">Finalizar compra 💗</button>' +
      '<p class="muted" style="text-align:center;font-size:14px;margin-top:10px">Pagamento seguro pelo Mercado Pago: Pix, cartão ou boleto.</p></div></div></section>';
  };
  draw();
  root.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rm) { cart.remove(b.dataset.rm); vCarrinho(root); return; }
    if (b.dataset.act === 'cupom') {
      cupom = $('#cupom').value.trim();
      try { resumo = await api('POST', '/api/coupons/check', { items: ids, coupon: cupom }); toast('Cupom aplicado 💗'); } catch (err) { resumo = null; toast(err.message); }
      draw();
    }
    if (b.dataset.act === 'finalizar') checkout(cart.get(), resumo?.coupon || '');
  };
}
async function checkout(ids, coupon) {
  if (!S.user) { sessionStorage.setItem('lumi.after', JSON.stringify({ ids, coupon })); location.hash = '#/entrar?compra=1'; toast('Entre ou crie sua conta para finalizar'); return; }
  try {
    const r = await api('POST', '/api/orders', { items: ids, coupon });
    cart.set(cart.get().filter((x) => !ids.includes(x)));
    if (r.checkoutUrl && r.provider === 'mercadopago') { location.href = r.checkoutUrl; return; }
    location.hash = '#/pedido/' + r.order.id + (r.checkoutUrl ? '?teste=1' : '');
  } catch (e) { toast(e.message); }
}
function vEntrar(root, q) {
  let modo = q.modo === 'cadastro' ? 'cadastro' : 'entrar';
  const draw = () => {
    root.innerHTML = '<section class="sec"><div class="wrap center"><div class="card"><h1 style="font-size:34px">' + (modo === 'entrar' ? 'Que bom te ver 💗' : 'Criar sua conta') + '</h1>' +
      (q.compra ? '<p class="muted">Falta pouco: entre ou crie sua conta para finalizar a compra. Seus produtos ficam guardados nela.</p>' : '') +
      '<div class="tabs"><button class="chip' + (modo === 'entrar' ? ' on' : '') + '" data-m="entrar">Entrar</button><button class="chip' + (modo === 'cadastro' ? ' on' : '') + '" data-m="cadastro">Criar conta</button></div>' +
      '<form id="auth">' + (modo === 'cadastro' ? '<label class="f">Seu nome<input name="name" autocomplete="name" required></label><div style="height:10px"></div>' : '') +
      '<label class="f">E-mail<input name="email" type="email" autocomplete="email" required></label><div style="height:10px"></div>' +
      '<label class="f">Senha' + (modo === 'cadastro' ? ' (mínimo 8 caracteres)' : '') + '<input name="password" type="password" autocomplete="' + (modo === 'cadastro' ? 'new-password' : 'current-password') + '" required minlength="' + (modo === 'cadastro' ? 8 : 1) + '"></label>' +
      '<button class="btn main" style="width:100%;margin-top:16px">' + (modo === 'entrar' ? 'Entrar' : 'Criar conta') + '</button></form></div></div></section>';
  };
  draw();
  root.onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { modo = b.dataset.m; draw(); } };
  root.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api('POST', modo === 'entrar' ? '/api/auth/login' : '/api/auth/register', f);
      S.user = r.user; await loadStore();
      toast(modo === 'entrar' ? 'Bem-vinda de volta ✿' : 'Conta criada ✿');
      const after = sessionStorage.getItem('lumi.after');
      if (after) { sessionStorage.removeItem('lumi.after'); const a = JSON.parse(after); checkout(a.ids, a.coupon); return; }
      location.hash = S.user.role === 'admin' ? '#/admin' : '#/conta';
    } catch (err) { toast(err.message); }
  };
}
async function vConta(root, q) {
  if (!S.user) { location.hash = '#/entrar'; return; }
  const aba = q.aba || 'compras';
  const head = '<section class="sec"><div class="wrap"><div class="row" style="justify-content:space-between"><h1 style="margin:0">Olá, ' + esc(S.user.name || 'linda') + ' 💗</h1><button class="btn sm ghost" data-act="sair">Sair</button></div>' +
    '<div class="tabs" style="margin-top:16px"><a class="chip' + (aba === 'compras' ? ' on' : '') + '" href="#/conta">Minhas compras</a><a class="chip' + (aba === 'pedidos' ? ' on' : '') + '" href="#/conta?aba=pedidos">Pedidos</a><a class="chip' + (aba === 'dados' ? ' on' : '') + '" href="#/conta?aba=dados">Meus dados</a>' + (S.user.role === 'admin' ? '<a class="chip" href="#/admin">Painel ✨</a>' : '') + '</div>';
  let body = '';
  if (aba === 'compras') {
    const { items } = await api('GET', '/api/library');
    body = items.length ? '<div class="lib">' + items.map((i) => '<div class="libi"><img src="' + esc(i.product.cover || '') + '" alt=""><div><b>' + esc(i.product.title) + '</b><div class="muted" style="font-size:13px">' + (i.product.version ? 'versão ' + esc(i.product.version) + ' · ' : '') + 'comprado em ' + fmtDate(i.paid_at) + '</div>' +
      '<button class="btn sm main" style="margin-top:8px" data-dl="' + i.product.id + '">⬇️ Baixar</button><div class="muted" style="font-size:12px;margin-top:4px">' + i.downloads_used + ' de ' + i.downloads_limit + ' downloads</div></div></div>').join('') + '</div>'
      : '<div class="empty"><div class="e">🌷</div>Você ainda não tem compras.<p><a class="btn main" href="#/loja" style="margin-top:14px">Ver produtos</a></p></div>';
  } else if (aba === 'pedidos') {
    const { orders } = await api('GET', '/api/orders');
    body = orders.length ? '<div class="card tbl"><table><thead><tr><th>Pedido</th><th>Data</th><th>Itens</th><th>Total</th><th>Situação</th></tr></thead><tbody>' + orders.map((o) => '<tr><td><a href="#/pedido/' + esc(o.id) + '">' + esc(o.id.slice(-6).toUpperCase()) + '</a></td><td>' + fmtDate(o.created_at) + '</td><td>' + o.items.map((i) => esc(i.title)).join(', ') + '</td><td class="num">' + money(o.total_cents) + '</td><td><span class="pill ' + o.status + '">' + o.status + '</span></td></tr>').join('') + '</tbody></table></div>' : '<div class="empty">Nenhum pedido ainda.</div>';
  } else {
    body = '<div class="card center" style="margin:0"><form id="dados"><label class="f">Nome<input name="name" value="' + esc(S.user.name || '') + '"></label><p class="muted" style="margin-top:10px">E-mail: ' + esc(S.user.email) + '</p>' +
      '<h3 style="margin-top:14px">Trocar senha</h3><label class="f">Senha atual<input name="password" type="password" autocomplete="current-password"></label><div style="height:10px"></div><label class="f">Nova senha<input name="newPassword" type="password" autocomplete="new-password" minlength="8"></label>' +
      '<button class="btn main" style="margin-top:14px">Salvar</button></form></div>';
  }
  root.innerHTML = head + body + '</div></section>';
  root.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'sair') { await api('POST', '/api/auth/logout'); S.user = null; await loadStore(); location.hash = '#/'; }
    if (b.dataset.dl) {
      b.disabled = true;
      try { const { url } = await api('POST', '/api/library/' + b.dataset.dl + '/link'); location.href = url; toast('Baixando… 💗'); setTimeout(() => vConta(root, q), 1500); }
      catch (err) { toast(err.message); b.disabled = false; }
    }
  };
  root.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (!f.newPassword) { delete f.newPassword; delete f.password; }
    try { const r = await api('PUT', '/api/me', f); S.user = r.user; toast('Dados salvos ✓'); } catch (err) { toast(err.message); }
  };
}
async function vPedido(root, id, q) {
  if (!S.user) { location.hash = '#/entrar'; return; }
  const qs = q.payment_id ? '?payment_id=' + encodeURIComponent(q.payment_id) : q.collection_id ? '?payment_id=' + encodeURIComponent(q.collection_id) : '';
  let r;
  try { r = await api('GET', '/api/orders/' + encodeURIComponent(id) + qs); } catch { root.innerHTML = '<div class="empty">Pedido não encontrado.</div>'; return; }
  const o = r.order;
  const pago = o.status === 'pago';
  root.innerHTML = '<section class="sec"><div class="wrap center" style="max-width:600px"><div class="card" style="text-align:center"><div style="font-size:54px">' + (pago ? '🎉' : o.status === 'pendente' ? '⏳' : '🥺') + '</div>' +
    '<h1 style="font-size:34px">' + (pago ? 'Pagamento confirmado!' : o.status === 'pendente' ? 'Aguardando pagamento' : 'Pedido ' + esc(o.status)) + '</h1>' +
    '<p class="muted">Pedido ' + esc(o.id.slice(-6).toUpperCase()) + ' · ' + money(o.total_cents) + '</p>' +
    '<div style="text-align:left;margin:14px 0">' + o.items.map((i) => '<div class="line"><img src="' + esc(i.cover || '') + '" alt=""><b>' + esc(i.title) + '</b><span class="price" style="font-size:18px">' + money(i.final_cents) + '</span></div>').join('') + '</div>' +
    (pago ? '<a class="btn main" href="#/conta">⬇️ Ir para Minhas compras</a>'
      : o.status === 'pendente' ? (r.paymentMode === 'teste' ? '<div class="warn" style="margin-bottom:12px">Modo teste: a loja ainda não está ligada ao Mercado Pago. Este botão simula um pagamento aprovado.</div><button class="btn main" data-act="simular">Simular pagamento aprovado</button>' : '<p class="muted">Se você pagou por Pix, a confirmação chega em alguns segundos. Esta página se atualiza sozinha.</p>')
        : '<a class="btn ghost" href="#/loja">Voltar para a loja</a>') + '</div></div></section>';
  root.onclick = async (e) => {
    if (e.target.closest('[data-act="simular"]')) { try { await api('POST', '/api/orders/' + o.id + '/simular-pagamento'); vPedido(root, id, {}); } catch (err) { toast(err.message); } }
  };
  if (o.status === 'pendente' && r.paymentMode !== 'teste') setTimeout(() => { if (location.hash.includes(id)) vPedido(root, id, {}); }, 4000);
}
function vAjuda(root) {
  const faq = [
    ['Como recebo o produto?', 'Assim que o pagamento é confirmado, o produto aparece em Minhas compras, na sua conta. É só tocar em Baixar. Nada é enviado pelo correio.'],
    ['Quais formas de pagamento?', 'Pix, cartão de crédito e boleto, pelo Mercado Pago. O Pix é confirmado em segundos; o boleto pode levar até 2 dias úteis.'],
    ['Consigo baixar no celular?', 'Sim. No iPhone, o arquivo vai para o app Arquivos. Abra o ZIP tocando nele. Recomendamos baixar também no computador para guardar uma cópia.'],
    ['O produto tem atualização?', 'Sim. Quando um pack é atualizado, a versão nova aparece automaticamente em Minhas compras, sem custo.'],
    ['E se eu me arrepender?', 'Pelo Código de Defesa do Consumidor, você pode pedir o cancelamento em até 7 dias após a compra. Fale com a gente pelos contatos no rodapé.'],
    ['Instalar a loja no iPhone', 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. A loja vira um ícone, como um app.'],
  ];
  root.innerHTML = '<section class="sec"><div class="wrap center" style="max-width:760px"><h1>Ajuda</h1>' + faq.map(([q, a]) => '<details class="faq"><summary>' + esc(q) + '</summary><p class="muted" style="margin-top:10px">' + esc(a) + '</p></details>').join('') + '</div></section>';
}

// pétalas desenhadas no topo da página inicial
function petals() {
  const s = $('#petals'); if (!s) return;
  const W = s.clientWidth, H = s.clientHeight; if (!W) return;
  let seed = 11; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cols = ['#F7B6CD', '#E3D3FA', '#FFE7A3', '#FFFFFF'];
  let g = '';
  for (let i = 0; i < Math.round(W / 70); i++) {
    const x = r() * W, y = r() * H, rr = 4 + r() * 9, c = cols[i % cols.length];
    g += '<g transform="translate(' + x.toFixed(0) + ' ' + y.toFixed(0) + ') rotate(' + Math.round(r() * 70) + ')" opacity=".55">' + [0, 72, 144, 216, 288].map((a) => '<ellipse rx="' + (rr * .55).toFixed(1) + '" ry="' + rr.toFixed(1) + '" cy="' + (-rr).toFixed(1) + '" fill="' + c + '" transform="rotate(' + a + ')"/>').join('') + '<circle r="' + (rr * .45).toFixed(1) + '" fill="#FFE08A"/></g>';
  }
  s.setAttribute('viewBox', '0 0 ' + W + ' ' + H); s.innerHTML = g;
}

// ---------- roteador ----------
async function route() {
  const [p, qs] = (location.hash.slice(2) || '').split('?');
  const parts = p.split('/'), q = Object.fromEntries(new URLSearchParams(qs || ''));
  const root = $('#app');
  root.onclick = null; root.onsubmit = null;
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.n === (parts[0] || '')));
  root.innerHTML = '<div class="loader"></div>';
  try {
    if (!S.store) await loadStore();
    const v = parts[0];
    if (v === 'loja') await vLoja(root, q);
    else if (v === 'p') await vProduto(root, parts[1]);
    else if (v === 'carrinho') await vCarrinho(root);
    else if (v === 'entrar') vEntrar(root, q);
    else if (v === 'conta') await vConta(root, q);
    else if (v === 'pedido') await vPedido(root, parts[1], q);
    else if (v === 'ajuda') vAjuda(root);
    else if (v === 'admin') { if (S.user?.role !== 'admin') { location.hash = S.user ? '#/' : '#/entrar'; return; } await renderAdmin(root, parts[1] || 'inicio', parts[2], q); }
    else await vHome(root);
    window.scrollTo(0, 0);
  } catch (e) { root.innerHTML = '<div class="empty"><div class="e">🥺</div>' + esc(e.message) + '</div>'; }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-buy],[data-cart]'); if (!b) return;
  if (b.dataset.cart) { cart.add(b.dataset.cart); b.textContent = 'No carrinho ✓'; toast('Colocado no carrinho 🛍️'); }
  if (b.dataset.buy) { cart.add(b.dataset.buy); checkout([b.dataset.buy], ''); }
});
// volta do Mercado Pago: /pedido/ID?payment_id=... vira #/pedido/ID?payment_id=...
const volta = /^\/pedido\/([\w-]+)$/.exec(location.pathname);
if (volta) history.replaceState(null, '', '/#/pedido/' + volta[1] + location.search);
addEventListener('hashchange', route);
route();
