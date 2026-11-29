# ✿ Ateliê Lumi

Estúdio de produção visual com IA para **moda feminina, e-commerce e TikTok Shop**.
O padrão são fotos claras, naturais e delicadas, com cara de iPhone e luz do dia, e fidelidade total à peça.

## O que ele faz

- **Estúdio:** gera por texto e por várias fotos de referência, com campos separados para roupa (frente, costas, lateral, detalhe), modelo, ambiente, acessórios, calçados e estilo. Tem as proporções 9:16 (padrão), 4:5, 1:1, 16:9 e outras.
- **Modelos:** tipo de corpo, altura, proporções, tom de pele, cabelo, maquiagem, pose, calçados, acessórios, enquadramento (pescoço/queixo para baixo, corpo inteiro…) e vista frontal, traseira ou lateral. Dá para salvar modelos favoritas com foto do rosto.
- **Biblioteca de ambientes:** 33 ambientes prontos (quartos, closets, salas, hotéis, boutiques, estúdios, externos). Dá para personalizar móveis, cortinas, piso, tapete, luz e paleta, criar **ambientes inéditos** com um clique, enviar foto de ambiente de referência e gerar uma prévia do ambiente vazio.
- **Edição:** provador virtual; troca de cor, modelo, ambiente, acessórios e pose; vistas frente/costas/lateral; catálogo sem modelo; remover ou substituir objetos; **pincel para editar só uma área**; ampliação; correção de anatomia; produto embalado; preparo para vídeo. Também dá para **travar** modelo, roupa, ambiente e iluminação.
- **Fidelidade ao produto:** regras rígidas no prompt (não inventa bolsos, botões, zíperes…), aviso quando falta a foto das costas e **comparação lado a lado** entre o original e a imagem gerada, com checklist e aprovação ou rejeição.
- **Produção em lote:** cores × modelos × ambientes × ângulos × poses viram uma fila automática, com custo estimado antes de começar, progresso, cancelamento, nova tentativa e **ZIP organizado** em `produto/cor/ambiente/ângulo` (todas ou só as aprovadas).
- **Organização:** galeria permanente com pastas, busca, filtros, favoritas, seleção em massa e "reutilizar configuração" de qualquer imagem antiga.
- **Vídeo da foto aprovada (Google Veo):** a foto vira o primeiro quadro, e você escolhe 10 movimentos de provador (girar, mãos no tecido, virar de costas…), a câmera e a fala da modelo em português. Dá para gerar de uma foto, das selecionadas na galeria ou de todas as aprovadas de uma produção. Os vídeos ficam na tela **Vídeos**.
- **Textos para TikTok Shop:** título do produto, títulos alternativos, descrição, destaques, legenda, hashtags, ganchos para os 3 primeiros segundos e roteiro de fala. A IA não inventa material nem detalhes.
- **Tirar fundo com um clique:** grátis no seu computador (preserva a peça pixel a pixel) ou com IA. O fundo pode ser transparente, branco ou de cor, com sombra suave opcional.
- **Paleta de cores da peça:** detecta as cores da foto, ignorando o fundo, e dá nomes em português (Lilás, Rosa bebê, Off-white…). Um toque e a cor entra no produto.
- **Campanhas:** salve um kit (modelos, ambientes, estilo, ângulos, IA) e aplique no Estúdio ou na Produção com um clique.
- **Backup:** exporta e importa tudo (banco, imagens e vídeos) num ZIP.
- **IA plugável:** Google Gemini, OpenAI e FLUX, com escolha de provedor, modelo, qualidade e resolução, e custo estimado em US$ e R$.
- **API interna documentada** ([docs/API.md](docs/API.md)) para o Claude Code e o seu fluxo de vídeos.
- **Instalável no celular** (adicione à tela inicial) e com a interface toda em português.

## Como rodar

Precisa de **Node.js 22.13+** (https://nodejs.org).

```bash
cd atelie-lumi
npm install
cp .env.example .env      # opcional: as chaves também podem ser cadastradas pela tela Ajustes
npm start
```

Abra **http://localhost:3333**. O terminal também mostra o endereço para abrir **no celular** (mesmo Wi-Fi).

1. Vá em **Ajustes → Chaves de API** e cole pelo menos uma chave:
   - Google Gemini (recomendado): https://aistudio.google.com/apikey
   - OpenAI: https://platform.openai.com/api-keys
   - FLUX / Black Forest Labs: https://dashboard.bfl.ai/
   - **Vídeos (Google Veo):** no Google Cloud (https://console.cloud.google.com/vertex-ai), ative o Vertex AI em **modo express** e crie uma chave de API. Ela é diferente da chave do Gemini.
2. Em **Criar**, envie a foto da peça, escolha modelo e ambiente e clique em **Gerar**.

Quer testar sem gastar? Escolha o provedor **"Teste (simulado, sem IA)"**. Ele gera imagens de mentira para você treinar fila, lote, galeria e ZIP.

## Usar de qualquer lugar (opcional)

Para abrir no celular fora de casa, publique numa hospedagem com **disco persistente** (Render, Railway, Fly.io ou uma VPS):
- Defina `APP_TOKEN` (uma senha longa) para proteger o app e a API.
- Aponte `DATA_DIR` para o disco persistente.
- Comando de início: `npm start`.

## Nunca perder nada

- O **código** está versionado neste repositório Git.
- Os **seus dados** (imagens, biblioteca, ajustes) ficam na pasta `data/`. Use **Ajustes → Backup completo** com frequência e guarde o ZIP na nuvem.

## Documentação

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md): arquitetura, modelos recomendados, custos e dependências
- [docs/API.md](docs/API.md): API interna para automações e Claude Code
- `npm test`: roda os testes automatizados
