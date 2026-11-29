// Cliente da API interna. O token (se o servidor exigir) fica só neste navegador.
const TOKEN_KEY = 'lumi.token';
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
export const setToken = (t) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* ok */ } };

export async function api(method, url, body) {
  const headers = {};
  const t = getToken();
  if (t) headers.authorization = `Bearer ${t}`;
  const isForm = body instanceof FormData;
  if (body && !isForm) headers['content-type'] = 'application/json';
  const res = await fetch(url, { method, headers, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  if (res.status === 401) {
    const tok = prompt('Este Ateliê está protegido. Digite o token de acesso:');
    if (tok) { setToken(tok); return api(method, url, body); }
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
