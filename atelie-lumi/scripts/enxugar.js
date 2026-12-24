// Usado ao publicar em servidores pequenos: remove só a remoção de fundo local (~280 MB, precisa
// de ~1 GB de RAM). Sem ela, "Tirar fundo" usa a IA da OpenAI. Para manter, defina INCLUIR_FUNDO_LOCAL=1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.INCLUIR_FUNDO_LOCAL === '1') {
  console.log('Remoção de fundo local mantida.');
  process.exit(0);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'node_modules');
const PESADOS = ['@imgly/background-removal-node', 'onnxruntime-node', 'onnxruntime-common'];
for (const p of PESADOS) {
  const alvo = path.join(root, p);
  if (alvo.startsWith(root + path.sep) && fs.existsSync(alvo)) {
    fs.rmSync(alvo, { recursive: true, force: true });
    console.log(`removido: node_modules/${p}`);
  }
}
