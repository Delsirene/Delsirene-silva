import os from 'node:os';
import { createApp } from './app.js';

const { app, cfg } = createApp();
app.listen(cfg.port, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`\n  ✿ Ateliê Lumi rodando!`);
  console.log(`  ➜ No computador:  http://localhost:${cfg.port}`);
  for (const ip of ips) console.log(`  ➜ No celular (mesmo Wi-Fi): http://${ip}:${cfg.port}`);
  console.log(`  ➜ Dados salvos em: ${cfg.dataDir}\n`);
});
