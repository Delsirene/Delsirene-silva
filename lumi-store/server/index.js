import { createApp } from './app.js';

if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_EMAIL) {
  console.error('\n  ✕ Defina ADMIN_EMAIL (o e-mail da dona da loja) antes de publicar.\n');
  process.exit(1);
}
const { app, dataDir } = createApp();
const port = Number(process.env.PORT || 3400);
app.listen(port, '0.0.0.0', () => {
  console.log(`\n  ✿ Lumi Store rodando em http://localhost:${port}`);
  console.log(`  ➜ Dados em: ${dataDir}`);
  console.log(`  ➜ Conta da administradora: ${process.env.ADMIN_EMAIL || '(defina ADMIN_EMAIL no .env)'}\n`);
});
