// Cliente da API interna. O token (se o servidor exigir) fica só neste navegador.
const TOKEN_KEY = 'lumi.token';
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
export const setToken = (t) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* ok */ } };

// Tela de entrada: aparece uma única vez mesmo com várias requisições ao mesmo tempo.
let pending = null;
function askToken(wrong) {
  if (pending) return pending;
  pending = new Promise((resolve) => {
    const bg = document.createElement('div');
    bg.className = 'login-bg';
    bg.innerHTML = `<form class="login-card">
      <div class="brand-logo" style="margin:0 auto 12px">✿</div>
      <h2>Ateliê Lumi</h2>
      <p class="muted">Digite sua senha de acesso para entrar.</p>
      <input type="password" autocomplete="current-password" placeholder="senha de acesso" required>
      <p class="login-err">${wrong ? 'Senha incorreta. Tente de novo.' : ''}</p>
      <button class="btn primary big" type="submit">Entrar ♡</button>
      <small class="muted">A senha fica salva só neste aparelho.</small>
    </form>`;
    document.body.append(bg);
    const input = bg.querySelector('input');
    setTimeout(() => input.focus(), 50);
    bg.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      setToken(input.value.trim());
      bg.remove();
      pending = null;
      resolve();
    });
  });
  return pending;
}

export async function api(method, url, body) {
  const headers = {};
  const t = getToken();
  if (t) headers.authorization = `Bearer ${t}`;
  const isForm = body instanceof FormData;
  if (body && !isForm) headers['content-type'] = 'application/json';
  const res = await fetch(url, { method, headers, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  if (res.status === 401) {
    await askToken(!!t);
    return api(method, url, body);
  }
  const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new Error(data?.error || `Erro ${res.status}`);
  return data;
}
export const GET = (u) => api('GET', u);
export const POST = (u, b) => api('POST', u, b || {});
export const PUT = (u, b) => api('PUT', u, b || {});
export const PATCH = (u, b) => api('PATCH', u, b || {});
export const DEL = (u) => api('DELETE', u);

/** URL de arquivo com token (para <img> e downloads). */
export function fileUrl(path) {
  const t = getToken();
  return t ? `${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(t)}` : path;
}
export const imgThumb = (id) => fileUrl(id.startsWith('i_') ? `/api/images/${id}/thumb` : `/api/assets/${id}/thumb`);
export const imgFull = (id) => fileUrl(id.startsWith('i_') ? `/api/images/${id}/file` : `/api/assets/${id}/file`);

export async function uploadFiles(files, kind = 'referencia') {
  const fd = new FormData();
  fd.append('kind', kind);
  for (const f of files) fd.append('files', f);
  return (await api('POST', '/api/assets', fd)).assets;
}
