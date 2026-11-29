// Configurações do app. Chaves de API ficam APENAS no servidor, criptografadas (AES-256-GCM)
// com uma chave-mestra gerada em data/.secret. A API nunca devolve a chave, só uma versão mascarada.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DEFAULT_SETTINGS = {
  defaultProvider: 'gemini',
  defaultModel: {
    gemini: 'gemini-3-pro-image-preview',
    openai: 'gpt-image-1.5',
    flux: 'flux-2-pro',
    mock: 'mock-v1',
  },
  defaultAspect: '9:16',
  defaultQuality: 'alta',
  concurrency: { gemini: 3, openai: 2, flux: 3, mock: 4, veo: 2, 'mock-video': 2 },
  defaultVideoModel: 'veo-3.1-fast-generate-001',
  textProvider: 'auto',
  textModel: { gemini: 'gemini-2.5-flash', openai: 'gpt-4.1-mini' },
  maxAttempts: 3,
  // Filtros de segurança: usa o nível MAIS PERMISSIVO que cada provedor oferece oficialmente.
  // Os provedores continuam aplicando as próprias políticas de uso; o app não contorna isso.
  providerFilter: 'minimo',
  usdToBrl: 5.4,
  openaiInputFidelity: true,
};

export const KEY_PROVIDERS = ['gemini', 'openai', 'flux', 'vertex'];

export function createSettings(db, cfg) {
  const secretFile = path.join(cfg.dataDir, '.secret');
  if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  const master = Buffer.from(fs.readFileSync(secretFile, 'utf8').trim(), 'hex');

  const encrypt = (text) => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', master, iv);
    const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
  };
  const decrypt = (blob) => {
    try {
      const [iv, tag, enc] = blob.split('.').map((s) => Buffer.from(s, 'base64'));
      const d = crypto.createDecipheriv('aes-256-gcm', master, iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
    } catch { return ''; }
  };

  const getRaw = (k) => db.get('SELECT value FROM settings WHERE key = ?', k)?.value;
  const setRaw = (k, v) => db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, v);

  function get() {
    const stored = getRaw('app');
    const s = stored ? JSON.parse(stored) : {};
    return deepMerge(structuredClone(DEFAULT_SETTINGS), s);
  }
  function set(patch) {
    const next = deepMerge(get(), patch || {});
    setRaw('app', JSON.stringify(next));
    return next;
  }
  function getKey(provider) {
    const blob = getRaw(`key:${provider}`);
    return (blob && decrypt(blob)) || cfg.envKeys[provider] || '';
  }
  function setKey(provider, value) {
    if (!value) db.run('DELETE FROM settings WHERE key = ?', `key:${provider}`);
    else setRaw(`key:${provider}`, encrypt(String(value).trim()));
  }
  function keyStatus() {
    const out = {};
    for (const p of KEY_PROVIDERS) {
      const k = getKey(p);
      out[p] = k ? { configured: true, masked: k.slice(0, 4) + '••••' + k.slice(-4), source: getRaw(`key:${p}`) ? 'app' : 'env' } : { configured: false };
    }
    return out;
  }
  return { get, set, getKey, setKey, keyStatus };
}

export function deepMerge(a, b) {
  for (const [k, v] of Object.entries(b || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object') a[k] = deepMerge(a[k], v);
    else a[k] = v;
  }
  return a;
}
