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
- **Textos para TikTok Shop:** título do produto, títulos alternativos, descrição, destaques, legenda, hashtags, ganchos para os 3 primeiros segundos e roteiro de fala. A IA não inventa material nem detalhes.
- **Tirar fundo com um clique:** grátis no seu computador (preserva a peça pixel a pixel) ou com IA. O fundo pode ser transparente, branco ou de cor, com sombra suave opcional.
- **Paleta de cores da peça:** detecta as cores da foto, ignorando o fundo, e dá nomes em português (Lilás, Rosa bebê, Off-white…). Um toque e a cor entra no produto.
- **Campanhas:** salve um kit (modelos, ambientes, estilo, ângulos, IA) e aplique no Estúdio ou na Produção com um clique.
- **Backup:** exporta e importa tudo (banco + imagens) num ZIP.
- **IA plugável:** Google Gemini, OpenAI e FLUX, com escolha de provedor, modelo, qualidade e resolução, e custo estimado em US$ e R$.
- **API interna documentada** ([docs/API.md](docs/API.md)) para o Claude Code e as suas automações.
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
2. Em **Criar**, envie a foto da peça, escolha modelo e ambiente e clique em **Gerar**.

Quer testar sem gastar? Escolha o provedor **"Teste (simulado, sem IA)"**. Ele gera imagens de mentira para você treinar fila, lote, galeria e ZIP.

## Publicar na internet (abrir no celular de qualquer lugar)

O repositório já tem a receita pronta (`render.yaml`, na raiz) para a **Render**. Dá para fazer tudo pelo celular:

1. Entre em **https://render.com** e crie a conta com **"Sign in with GitHub"**. Na primeira vez, autorize a Render a ver o repositório `delsirene-silva`.
2. Toque em **New → Blueprint**, escolha o repositório `delsirene-silva` e o **branch** onde o Ateliê está (hoje, `claude/gifted-maxwell-gvxkbo`).
3. A Render mostra o que vai criar: o site `atelie-lumi` e um disco de 5 GB para as fotos. Se quiser, cole as chaves de IA (`GEMINI_API_KEY` etc.). Também dá para cadastrar depois, pela tela Ajustes do app. Toque em **Apply**.
4. Espere a publicação terminar (uns 3 a 5 minutos). O endereço aparece no topo, algo como `https://atelie-lumi.onrender.com`.
5. Pegue sua **senha de acesso** em **atelie-lumi → Environment → `APP_TOKEN`** (toque no olho para ver). Ela foi criada aleatoriamente para você.
6. Abra o endereço no celular, digite a senha e use **"Adicionar à tela de início"** para virar um app.

**Custo da Render:** o plano gratuito apaga os arquivos, então a receita usa o plano **Starter** com disco permanente. São cerca de **US$ 7/mês + US$ 0,25 por GB de disco** (≈ US$ 8,25 ≈ R$ 45/mês com 5 GB). Confira os preços atuais na própria Render. Os créditos de IA são cobrados à parte, por cada provedor.

**Bom saber:**
- Online, o app **só abre com senha** e se recusa a iniciar se `APP_TOKEN` não estiver definida.
- Para economizar memória no servidor, a remoção de fundo "no computador" não vai junto. No app publicado, **Tirar fundo usa a IA da OpenAI**. Para incluí-la, defina `INCLUIR_FUNDO_LOCAL=1` e use um plano com pelo menos 1 GB de RAM.
- Cada atualização enviada ao branch é publicada sozinha.
- Mesmo com o disco permanente, faça **Ajustes → Backup completo** de vez em quando.
- Outras hospedagens (Railway, Fly.io, VPS): use o `Dockerfile` e monte um disco permanente em `/data`.

## Nunca perder nada

- O **código** está versionado neste repositório Git.
- Os **seus dados** (imagens, biblioteca, ajustes) ficam na pasta `data/`. Use **Ajustes → Backup completo** com frequência e guarde o ZIP na nuvem.

## Documentação

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md): arquitetura, modelos recomendados, custos e dependências
- [docs/API.md](docs/API.md): API interna para automações e Claude Code
- `npm test`: roda os testes automatizados
