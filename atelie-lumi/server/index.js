import os from 'node:os';
import { createApp } from './app.js';

if (process.env.NODE_ENV === 'production' && !process.env.APP_TOKEN) {
  console.error('\n  ✕ Ateliê Lumi: defina APP_TOKEN (senha de acesso) antes de publicar na internet.\n');
  process.exit(1);
}

const { app, cfg } = createApp();
app.listen(cfg.port, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`\n  ✿ Ateliê Lumi rodando!`);
  console.log(`  ➜ No computador:  http://localhost:${cfg.port}`);
  for (const ip of ips) console.log(`  ➜ No celular (mesmo Wi-Fi): http://${ip}:${cfg.port}`);
  console.log(`  ➜ Dados salvos em: ${cfg.dataDir}`);
  console.log(cfg.appToken ? '  ➜ Protegido por senha (APP_TOKEN) 🔒\n' : '  ➜ Sem senha: use só na sua rede de casa.\n');
});
