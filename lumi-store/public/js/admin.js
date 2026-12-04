// Painel da administradora: resumo, produtos, pedidos, clientes, cupons e ajustes.
import { $, esc, money, fmtDate, toast, api, priceTag } from './loja.js';

const MENU = [['inicio', '✨ Resumo'], ['produtos', '👗 Produtos'], ['pedidos', '🧾 Pedidos'], ['clientes', '💁‍♀️ Clientes'], ['cupons', '🎟️ Cupons'], ['ajustes', '⚙️ Ajustes']];
const reais = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
const cents = (s) => { s = String(s || '').replace(/[^\d,.-]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = parseFloat(s); return Number.isFinite(n) ? Math.round(n * 100) : null; };
const ST = { pago: 'Pago', pendente: 'Pendente', cancelado: 'Cancelado', reembolsado: 'Reembolsado' };

export async function renderAdmin(root, view, arg, q) {
  const side = '<nav class="side">' + MENU.map(([id, l]) => '<a href="#/admin/' + id + '" class="' + (view === id || (view === 'produto' && id === 'produtos') ? 'on' : '') + '">' + l + '</a>').join('') + '<a href="#/">🛍️ Ver a loja</a></nav>';
  const main = document.createElement('div');
  root.innerHTML = '<div class="wrap adm">' + side + '<div id="admMain"></div></div>';
  const m = $('#admMain');
  const V = { inicio: vResumo, produtos: vProdutos, produto: vProduto, pedidos: vPedidos, clientes: vClientes, cupons: vCupons, ajustes: vAjustes }[view] || vResumo;
  await V(m, arg, q);
  void main;
}

async function vResumo(m) {
  const s = await api('GET', '/api/admin/stats');
  const max = Math.max(1, ...s.series.map((x) => x.v));
  const ck = s.checklist;
  const check = (done, t, link) => '<div class="check' + (done ? ' done' : '') + '"><span class="b">' + (done ? '✓' : '·') + '</span><div>' + t + (done || !link ? '' : ' <a href="' + link + '">fazer agora →</a>') + '</div></div>';
  m.innerHTML = '<h1>Resumo</h1>' +
    (s.paymentMode === 'teste' ? '<div class="warn" style="margin-bottom:16px">A loja está em <b>modo teste</b>: as compras são simuladas. Conecte o Mercado Pago em <a href="#/admin/ajustes">Ajustes</a> para vender de verdade.</div>' : '') +
    '<div class="kpis"><div class="kpi"><small>Hoje</small><b>' + money(s.today) + '</b></div><div class="kpi"><small>Este mês</small><b>' + money(s.month) + '</b></div><div class="kpi"><small>Total vendido</small><b>' + money(s.total) + '</b></div><div class="kpi"><small>Pedidos pagos</small><b>' + s.orders + '</b></div><div class="kpi"><small>Clientes</small><b>' + s.customers + '</b></div><div class="kpi"><small>Downloads</small><b>' + s.downloads + '</b></div></div>' +
    '<div class="card" style="margin-top:16px"><h3>Vendas dos últimos 30 dias</h3><div class="bars">' + s.series.map((x) => '<i title="' + esc(x.d + ': ' + money(x.v)) + '" style="height:' + Math.max(2, x.v / max * 100) + '%"></i>').join('') + '</div></div>' +
    '<div class="grid2" style="margin-top:16px"><div class="card"><h3>Mais vendidos</h3>' + (s.top.length ? s.top.map((t, i) => '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><span>' + (i + 1) + 'º ' + esc(t.title) + ' <span class="muted">(' + t.n + ')</span></span><b>' + money(t.v) + '</b></div>').join('') : '<p class="muted">Ainda sem vendas.</p>') + '</div>' +
    '<div class="card"><h3>Para a loja ficar pronta</h3>' + check(ck.produtos > 0, 'Publicar pelo menos um produto (' + ck.produtos + ' publicados)', '#/admin/produtos') + check(ck.semArquivo === 0 && ck.produtos > 0, 'Todos os produtos publicados com arquivo', '#/admin/produtos') + check(ck.pagamento, 'Conectar o Mercado Pago (Pix e cartão)', '#/admin/ajustes') + (s.pending ? '<p class="muted" style="margin-top:8px">' + s.pending + ' pedido(s) aguardando pagamento.</p>' : '') + '</div></div>';
}

async function vProdutos(m) {
  const { products } = await api('GET', '/api/admin/products');
  m.innerHTML = '<div class="row" style="justify-content:space-between"><h1 style="margin:0">Produtos</h1><button class="btn main" data-act="novo">+ Novo produto</button></div>' +
    '<div class="card tbl" style="margin-top:16px"><table><thead><tr><th></th><th>Produto</th><th>Preço</th><th>Arquivo</th><th>Vendas</th><th>Situação</th></tr></thead><tbody>' +
    products.map((p) => '<tr><td><img class="thumb" src="' + esc(p.cover || '') + '" alt=""></td><td><a href="#/admin/produto/' + p.id + '"><b>' + esc(p.title) + '</b></a><br><span class="muted">' + esc(p.category || '') + '</span></td><td>' + priceTag(p) + '</td><td>' + (p.has_file ? '✓ ' + esc(p.file_name || '') : '<span style="color:var(--warn)">falta enviar</span>') + '</td><td>' + p.sales + '</td><td><span class="pill ' + (p.published ? 'pago' : 'pendente') + '">' + (p.published ? 'publicado' : 'rascunho') + '</span>' + (p.featured ? ' ⭐' : '') + '</td></tr>').join('') +
    '</tbody></table>' + (products.length ? '' : '<div class="empty">Nenhum produto ainda.</div>') + '</div>';
  m.onclick = async (e) => {
    if (!e.target.closest('[data-act="novo"]')) return;
    try { const { product } = await api('POST', '/api/admin/products', { title: 'Novo produto', price_cents: 0 }); location.hash = '#/admin/produto/' + product.id; } catch (err) { toast(err.message); }
  };
}

async function vProduto(m, id) {
  const { products } = await api('GET', '/api/admin/products');
  const p = products.find((x) => x.id === id);
  if (!p) { m.innerHTML = '<div class="empty">Produto não encontrado.</div>'; return; }
  m.innerHTML = '<p><a href="#/admin/produtos">← Produtos</a></p><div class="row" style="justify-content:space-between"><h1 style="margin:0">' + esc(p.title) + '</h1><span class="pill ' + (p.published ? 'pago' : 'pendente') + '">' + (p.published ? 'publicado' : 'rascunho') + '</span></div>' +
    '<div class="grid2" style="margin-top:16px;align-items:start"><form class="card" id="pf">' +
    '<label class="f">Nome<input name="title" value="' + esc(p.title) + '" required></label><div style="height:10px"></div>' +
    '<label class="f">Frase curta<input name="subtitle" value="' + esc(p.subtitle || '') + '" placeholder="ex.: 40 prompts de quartos claros"></label><div style="height:10px"></div>' +
    '<div class="grid2"><label class="f">Preço (R$)<input name="price" inputmode="decimal" value="' + reais(p.price_cents) + '" placeholder="0,00 = grátis"></label><label class="f">Preço promocional (R$)<input name="promo" inputmode="decimal" value="' + reais(p.promo_cents) + '" placeholder="opcional"></label></div><div style="height:10px"></div>' +
    '<div class="grid2"><label class="f">Categoria<input name="category" value="' + esc(p.category || '') + '" placeholder="ex.: Prompts de ambiente"></label><label class="f">Versão<input name="version" value="' + esc(p.version || '') + '" placeholder="1.0"></label></div><div style="height:10px"></div>' +
    '<label class="f">Descrição (linhas que começam com • viram a lista "O que vem no pack")<textarea name="description" rows="9">' + esc(p.description || '') + '</textarea></label>' +
    '<label class="row" style="margin-top:10px;font-weight:700"><input type="checkbox" name="featured"' + (p.featured ? ' checked' : '') + '> ⭐ Mostrar nos destaques</label>' +
    '<div class="row" style="margin-top:16px"><button class="btn main">Salvar</button><a class="btn ghost" href="#/p/' + esc(p.slug) + '">Ver na loja</a></div></form>' +
    '<div><div class="card"><h3>Capa</h3>' + (p.cover ? '<img src="' + esc(p.cover) + '" alt="" style="width:100%;max-width:260px;border-radius:16px;display:block;margin-bottom:10px">' : '') + '<label class="btn sm">Trocar capa<input type="file" accept="image/*" id="capa" hidden></label><p class="muted" style="font-size:13px;margin-top:8px">Vertical, 4:5. JPG, PNG ou WEBP.</p></div>' +
    '<div class="card" style="margin-top:14px"><h3>Arquivo para download</h3><p class="muted" style="font-size:14px">' + (p.has_file ? '✓ ' + esc(p.file_name) + ' · ' + (p.file_size / 1048576).toFixed(1).replace('.', ',') + ' MB' : 'Nenhum arquivo ainda.') + '</p><label class="btn sm">' + (p.has_file ? 'Enviar nova versão' : 'Enviar ZIP ou PDF') + '<input type="file" accept=".zip,.pdf,application/zip,application/pdf" id="arquivo" hidden></label><div class="progress" id="prog" hidden><i></i></div>' +
    '<p class="muted" style="font-size:13px;margin-top:8px">O arquivo fica guardado em área protegida: só baixa quem comprou, por um link que expira em 10 minutos. Ao enviar uma nova versão, quem já comprou recebe a nova automaticamente.</p></div>' +
    '<div class="card" style="margin-top:14px"><h3>Publicação</h3>' + (p.published ? '<button class="btn ghost" data-pub="0">Tirar da loja</button>' : '<button class="btn main" data-pub="1"' + (p.has_file ? '' : ' disabled') + '>Publicar na loja ✿</button>' + (p.has_file ? '' : '<p class="muted" style="font-size:13px;margin-top:8px">Envie o arquivo antes de publicar.</p>')) +
    '<div style="margin-top:14px"><button class="btn sm no" data-act="apagar">Apagar produto</button></div></div></div></div>';
  m.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { title: f.get('title'), subtitle: f.get('subtitle'), price_cents: cents(f.get('price')) ?? 0, promo_cents: cents(f.get('promo')), category: f.get('category'), version: f.get('version'), description: f.get('description'), featured: f.get('featured') === 'on' };
    try { await api('PUT', '/api/admin/products/' + id, body); toast('Produto salvo ✓'); vProduto(m, id); } catch (err) { toast(err.message); }
  };
  m.onchange = (e) => {
    if (e.target.id === 'capa' && e.target.files[0]) upload('/api/admin/products/' + id + '/cover', e.target.files[0], () => { toast('Capa atualizada ✓'); vProduto(m, id); });
    if (e.target.id === 'arquivo' && e.target.files[0]) upload('/api/admin/products/' + id + '/file', e.target.files[0], () => { toast('Arquivo enviado ✓'); vProduto(m, id); }, $('#prog'));
  };
  m.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pub) { try { await api('PUT', '/api/admin/products/' + id, { published: b.dataset.pub === '1' }); toast(b.dataset.pub === '1' ? 'Publicado na loja ✿' : 'Saiu da loja'); vProduto(m, id); } catch (err) { toast(err.message); } }
    if (b.dataset.act === 'apagar') {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Toque de novo para apagar'; return; }
      try { const r = await api('DELETE', '/api/admin/products/' + id); toast(r.message || 'Produto apagado'); location.hash = '#/admin/produtos'; } catch (err) { toast(err.message); }
    }
  };
}
function upload(url, file, done, prog) {
  const fd = new FormData(); fd.append('file', file);
  const x = new XMLHttpRequest();
  x.open('POST', url);
  if (prog) { prog.hidden = false; x.upload.onprogress = (e) => { if (e.lengthComputable) prog.firstChild.style.width = (e.loaded / e.total * 100) + '%'; }; }
  x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch { /* ok */ } if (x.status >= 200 && x.status < 300) done(d); else { toast(d.error || 'Falha no envio'); if (prog) prog.hidden = true; } };
  x.onerror = () => toast('Falha de conexão no envio');
  x.send(fd);
}

async function vPedidos(m, _arg, q) {
  const st = q.status || '';
  const { orders } = await api('GET', '/api/admin/orders' + (st ? '?status=' + st : ''));
  m.innerHTML = '<h1>Pedidos</h1><div class="tabs"><a class="chip' + (!st ? ' on' : '') + '" href="#/admin/pedidos">Todos</a>' + Object.entries(ST).map(([k, l]) => '<a class="chip' + (st === k ? ' on' : '') + '" href="#/admin/pedidos?status=' + k + '">' + l + '</a>').join('') + '</div>' +
    '<div class="card tbl"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Situação</th><th></th></tr></thead><tbody>' +
    orders.map((o) => '<tr><td><b>' + esc(o.id.slice(-6).toUpperCase()) + '</b><br><span class="muted">' + fmtDate(o.created_at) + '</span></td><td>' + esc(o.name || '') + '<br><span class="muted">' + esc(o.email || '') + '</span></td><td>' + o.items.map((i) => esc(i.title)).join(', ') + (o.coupon ? '<br><span class="muted">cupom ' + esc(o.coupon) + '</span>' : '') + '</td><td class="num">' + money(o.total_cents) + '</td><td><span class="pill ' + o.status + '">' + ST[o.status] + '</span><br><span class="muted" style="font-size:12px">' + esc(o.provider || '') + '</span></td><td>' +
      (o.status === 'pendente' ? '<button class="btn sm ok" data-st="pago" data-id="' + o.id + '">Marcar pago</button> <button class="btn sm ghost" data-st="cancelado" data-id="' + o.id + '">Cancelar</button>' : o.status === 'pago' ? '<button class="btn sm ghost" data-st="reembolsado" data-id="' + o.id + '">Reembolsado</button>' : '') + '</td></tr>').join('') +
    '</tbody></table>' + (orders.length ? '' : '<div class="empty">Nenhum pedido.</div>') + '</div><p class="muted" style="font-size:13px">"Marcar pago" serve para pagamentos recebidos por fora (ex.: Pix direto). Reembolsos de verdade são feitos no painel do Mercado Pago; aqui você só registra, e o produto sai da biblioteca da cliente.</p>';
  m.onclick = async (e) => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Confirmar?'; return; }
    try { await api('PATCH', '/api/admin/orders/' + b.dataset.id, { status: b.dataset.st }); toast('Pedido atualizado ✓'); vPedidos(m, null, q); } catch (err) { toast(err.message); }
  };
}

async function vClientes(m) {
  const { customers } = await api('GET', '/api/admin/customers');
  m.innerHTML = '<h1>Clientes</h1><div class="card tbl"><table><thead><tr><th>Cliente</th><th>Desde</th><th>Compras</th><th>Total</th></tr></thead><tbody>' +
    customers.map((c) => '<tr><td><b>' + esc(c.name || '—') + '</b>' + (c.role === 'admin' ? ' <span class="pill pago">você</span>' : '') + '<br><span class="muted">' + esc(c.email) + '</span></td><td>' + fmtDate(c.created_at) + '</td><td>' + c.orders + '</td><td class="num">' + money(c.spent) + '</td></tr>').join('') + '</tbody></table></div>';
}

async function vCupons(m) {
  const { coupons } = await api('GET', '/api/admin/coupons');
  m.innerHTML = '<h1>Cupons</h1><form class="card" id="cf"><div class="grid2"><label class="f">Código<input name="code" placeholder="BEMVINDA10" required></label><label class="f">Tipo<select name="kind"><option value="pct">% de desconto</option><option value="valor">R$ de desconto</option></select></label>' +
    '<label class="f">Valor<input name="value" inputmode="decimal" placeholder="10" required></label><label class="f">Válido até (opcional)<input name="expires" type="date"></label><label class="f">Limite de usos (opcional)<input name="max_uses" inputmode="numeric"></label></div><button class="btn main" style="margin-top:14px">Criar cupom</button></form>' +
    '<div class="card tbl" style="margin-top:16px"><table><thead><tr><th>Código</th><th>Desconto</th><th>Usos</th><th>Validade</th><th></th></tr></thead><tbody>' +
    coupons.map((c) => '<tr><td><b>' + esc(c.code) + '</b></td><td>' + (c.kind === 'pct' ? c.value + '%' : money(c.value)) + '</td><td>' + c.uses + (c.max_uses ? ' / ' + c.max_uses : '') + '</td><td>' + (c.expires ? fmtDate(c.expires + 'T12:00') : 'sem prazo') + '</td><td><button class="btn sm ' + (c.active ? 'ghost' : 'ok') + '" data-toggle="' + esc(c.code) + '" data-on="' + (c.active ? 0 : 1) + '">' + (c.active ? 'Pausar' : 'Ativar') + '</button> <button class="btn sm no" data-del="' + esc(c.code) + '">Apagar</button></td></tr>').join('') + '</tbody></table>' + (coupons.length ? '' : '<div class="empty">Nenhum cupom ainda.</div>') + '</div>';
  m.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const value = f.kind === 'valor' ? cents(f.value) : Math.round(Number(String(f.value).replace(',', '.')));
    try { await api('POST', '/api/admin/coupons', { ...f, value, max_uses: f.max_uses ? Number(f.max_uses) : null }); toast('Cupom criado 🎟️'); vCupons(m); } catch (err) { toast(err.message); }
  };
  m.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.toggle) { await api('PUT', '/api/admin/coupons/' + encodeURIComponent(b.dataset.toggle), { active: b.dataset.on === '1' }); vCupons(m); }
    if (b.dataset.del) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Confirmar'; return; } await api('DELETE', '/api/admin/coupons/' + encodeURIComponent(b.dataset.del)); vCupons(m); }
  };
}

async function vAjustes(m) {
  const { settings: s, mp } = await api('GET', '/api/admin/settings');
  m.innerHTML = '<h1>Ajustes</h1><form class="card" id="af"><h3>Sua loja</h3><label class="f">Nome da loja<input name="store_name" value="' + esc(s.store_name || '') + '"></label><div style="height:10px"></div>' +
    '<label class="f">Frase de apresentação<input name="tagline" value="' + esc(s.tagline || '') + '"></label><div style="height:10px"></div>' +
    '<label class="f">Sobre a loja<textarea name="about" rows="4">' + esc(s.about || '') + '</textarea></label><div style="height:10px"></div>' +
    '<div class="grid2"><label class="f">Instagram<input name="instagram" value="' + esc(s.instagram || '') + '" placeholder="@sualoja"></label><label class="f">WhatsApp<input name="whatsapp" value="' + esc(s.whatsapp || '') + '" placeholder="5511999999999"></label><label class="f">E-mail de contato<input name="contact_email" type="email" value="' + esc(s.contact_email || '') + '"></label><label class="f">Downloads por produto (por cliente)<input name="download_limit" inputmode="numeric" value="' + esc(s.download_limit || '20') + '"></label></div>' +
    '<button class="btn main" style="margin-top:14px">Salvar</button></form>' +
    '<form class="card" id="mpf" style="margin-top:16px"><h3>💳 Mercado Pago (Pix, cartão e boleto)</h3>' + (mp.configured ? '<p><span class="pill pago">conectado</span> ' + esc(mp.masked) + (mp.test ? ' <span class="pill pendente">credencial de teste</span>' : '') + '</p>' : '<p class="muted">Ainda não conectado: a loja está em modo teste.</p>') +
    '<ol class="muted" style="font-size:14px;padding-left:20px"><li>Entre em <b>mercadopago.com.br/developers</b> com a sua conta do Mercado Pago.</li><li>Em <b>Suas integrações</b>, crie uma aplicação (Checkout Pro).</li><li>Em <b>Credenciais de produção</b>, copie o <b>Access Token</b> (começa com APP_USR-) e cole aqui.</li></ol>' +
    '<label class="f">Access Token<input name="mp_access_token" type="password" autocomplete="off" placeholder="' + (mp.configured ? 'cole um novo para trocar' : 'APP_USR-…') + '"></label><div class="row" style="margin-top:14px"><button class="btn main">Salvar token</button>' + (mp.configured ? '<button class="btn ghost" type="button" data-act="desligar">Voltar ao modo teste</button>' : '') + '</div></form>';
  m.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (e.target.id === 'mpf' && !f.mp_access_token) return toast('Cole o Access Token');
    try { await api('PUT', '/api/admin/settings', f); toast('Salvo ✓'); vAjustes(m); } catch (err) { toast(err.message); }
  };
  m.onclick = async (e) => { if (e.target.closest('[data-act="desligar"]')) { await api('PUT', '/api/admin/settings', { mp_access_token: '' }); toast('Modo teste ligado'); vAjustes(m); } };
}
