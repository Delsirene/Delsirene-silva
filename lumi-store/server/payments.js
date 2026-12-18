// Pagamentos. Mercado Pago Checkout Pro (Pix, cartão e boleto na página segura do Mercado Pago).
// A confirmação NUNCA confia no aviso recebido: o servidor consulta o pagamento na API do Mercado Pago.
// Sem chave configurada, a loja fica em "modo teste": um botão simula o pagamento aprovado.
const MP = 'https://api.mercadopago.com';

export function createPayments({ settings }) {
  const token = () => settings.get('mp_access_token') || process.env.MP_ACCESS_TOKEN || '';
  const mode = () => (token() ? 'mercadopago' : 'teste');

  async function createCheckout({ order, user, baseUrl }) {
    if (mode() === 'teste') return { provider: 'teste', url: `${baseUrl}/#/pedido/${order.id}?teste=1` };
    const body = {
      items: order.items.map((i) => ({ id: i.product_id, title: i.title, quantity: 1, currency_id: 'BRL', unit_price: i.final_cents / 100 })),
      payer: { email: user.email, name: user.name || undefined },
      external_reference: order.id,
      statement_descriptor: (settings.get('store_name') || 'LUMI STORE').slice(0, 13),
      back_urls: { success: `${baseUrl}/pedido/${order.id}`, pending: `${baseUrl}/pedido/${order.id}`, failure: `${baseUrl}/pedido/${order.id}` },
      auto_return: 'approved',
      notification_url: `${baseUrl}/api/webhooks/mercadopago`,
    };
    const r = await fetch(`${MP}/checkout/preferences`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.init_point) throw Object.assign(new Error('Não foi possível abrir o pagamento agora. Tente de novo em instantes.'), { status: 502, detail: data });
    return { provider: 'mercadopago', url: data.init_point, ref: data.id };
  }

  /** Consulta o pagamento direto na API (fonte da verdade). */
  async function fetchPayment(paymentId) {
    const r = await fetch(`${MP}/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { authorization: `Bearer ${token()}` } });
    if (!r.ok) throw new Error(`Mercado Pago respondeu ${r.status}`);
    const p = await r.json();
    return { id: String(p.id), status: p.status, orderId: p.external_reference, amountCents: Math.round(Number(p.transaction_amount) * 100), method: p.payment_method_id };
  }

  /** Procura o pagamento mais recente de um pedido (quando o aviso do Mercado Pago atrasa). */
  async function findByOrder(orderId) {
    const r = await fetch(`${MP}/v1/payments/search?external_reference=${encodeURIComponent(orderId)}&sort=date_created&criteria=desc`, { headers: { authorization: `Bearer ${token()}` } });
    if (!r.ok) return null;
    const d = await r.json();
    const p = (d.results || []).find((x) => x.status === 'approved') || d.results?.[0];
    return p ? { id: String(p.id), status: p.status, orderId: p.external_reference, amountCents: Math.round(Number(p.transaction_amount) * 100) } : null;
  }

  return { mode, createCheckout, fetchPayment, findByOrder };
}
