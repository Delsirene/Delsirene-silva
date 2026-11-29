// Teste de fumaça da interface num navegador real (pulado se o Playwright não estiver instalado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestServer } from './helpers.js';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* sem playwright */ }

test('todas as telas abrem sem erros e a geração aparece', { skip: !chromium && 'Playwright não instalado' }, async () => {
  const t = await startTestServer();
  const browser = await chromium.launch();
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on('pageerror', (e) => errors.push(e.message));
    for (const r of ['criar', 'editar', 'lote', 'galeria', 'videos', 'biblioteca', 'config']) {
      await page.goto(`${t.base}/#/${r}`);
      await page.waitForSelector('.page-head', { timeout: 8000 }).catch(async (e) => { throw new Error(r + ': ' + (await page.innerText('#view')).slice(0, 200) + ' ' + errors.join(';')); });
    }
    await page.goto(`${t.base}/#/criar`);
    await page.waitForSelector('text=Gerar imagem');
    await page.click('text=Gerar imagem');
    await page.waitForSelector('#studioResults .tile img', { timeout: 10000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await t.stop(); }
});
