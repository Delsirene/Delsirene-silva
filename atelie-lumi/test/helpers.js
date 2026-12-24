import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createApp } from '../server/app.js';

export async function startTestServer(opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumi-test-'));
  const ctx = createApp({ dataDir, port: 0, ...opts });
  ctx.settings.set({ defaultProvider: 'mock' });
  const server = await new Promise((r) => { const s = ctx.app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = async (method, url, body, headers = {}) => {
    const isForm = body instanceof FormData;
    const res = await fetch(base + url, { method, headers: { ...(isForm || !body ? {} : { 'content-type': 'application/json' }), ...headers }, body: isForm ? body : body ? JSON.stringify(body) : undefined });
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, body: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()), headers: res.headers };
  };
  return {
    ...ctx, base, api, dataDir,
    async stop() { await new Promise((r) => server.close(r)); ctx.close(); fs.rmSync(dataDir, { recursive: true, force: true }); },
  };
}

export async function samplePng(w = 300, h = 400, color = '#F4C2D7') {
  return sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();
}

export async function uploadRef(api, buf, kind = 'roupa') {
  const fd = new FormData();
  fd.append('kind', kind);
  fd.append('files', new Blob([buf], { type: 'image/png' }), 'ref.png');
  const r = await api('POST', '/api/assets', fd);
  return r.body.assets[0].id;
}
