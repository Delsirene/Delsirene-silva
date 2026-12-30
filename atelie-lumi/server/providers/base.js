export class ProviderError extends Error {
  constructor(message, { retryable = false, status, code } = {}) {
    super(message);
    this.retryable = retryable;
    this.status = status;
    this.code = code;
  }
}

export const isRetryableStatus = (s) => s === 408 || s === 429 || (s >= 500 && s <= 504);

/** fetch com tratamento de erro padronizado e mensagens em português. */
export async function httpJson(url, opts, providerName) {
  let res;
  try {
    res = await fetch(url, opts);
  } catch (e) {
    if (e.name === 'AbortError') throw new ProviderError('Cancelado', { code: 'canceled' });
    throw new ProviderError(`Falha de conexão com ${providerName}: ${e.message}`, { retryable: true });
  }
  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!res.ok) {
    const msg = body?.error?.message || body?.detail?.[0]?.msg || body?.detail || body?.message || text.slice(0, 300);
    const hint = res.status === 401 || res.status === 403 ? ' (verifique a chave de API em Configurações)'
      : res.status === 429 ? ' (limite de uso atingido — o app tentará novamente)' : '';
    throw new ProviderError(`${providerName} respondeu ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}${hint}`, { retryable: isRetryableStatus(res.status), status: res.status });
  }
  return body;
}

export const mimeOf = (buf) => {
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return 'image/png';
};

export const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new ProviderError('Cancelado', { code: 'canceled' })); }, { once: true });
});
