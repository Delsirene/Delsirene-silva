# Arquitetura técnica do Ateliê Lumi

## Visão geral

```
 Navegador (computador ou celular)          Servidor Node.js (seu computador ou nuvem)
 ┌───────────────────────────┐   HTTP/JSON   ┌───────────────────────────────────────────┐
 │ Interface pt-BR (public/) │ ────────────▶ │ API interna /api  (server/app.js)          │
 │ Estúdio · Edição · Lote   │               │  ├─ Montador de prompt (server/prompt)     │
 │ Galeria · Biblioteca      │ ◀──────────── │  ├─ Fila persistente (services/queue.js)   │
 └───────────────────────────┘               │  ├─ Provedores (server/providers)  ──────────▶ Google Gemini
 Claude Code / automações ──── mesma API ──▶ │  │     interface única, plugável    ──────────▶ OpenAI
                                             │  │                                  ──────────▶ FLUX (BFL)
                                             │  ├─ Imagens: sharp (recorte, máscara, miniaturas, ampliação)
                                             │  └─ SQLite embutido + pasta data/ (imagens e uploads)
                                             └───────────────────────────────────────────┘
```

- **Sem build e sem framework no frontend:** HTML, CSS e JavaScript puro em módulos. Nada para compilar e menos peças para quebrar.
- **Backend:** Node.js 22+, Express, banco **SQLite embutido no Node** (`node:sqlite`), então não há banco externo para instalar.
- **Chaves de API:** só no servidor, criptografadas com AES-256-GCM (chave-mestra em `data/.secret`). O navegador nunca recebe a chave, só uma versão mascarada (`sk-p••••abcd`).
- **Fila:** fica gravada no banco, então sobrevive a reinícios. Tem limite de simultaneidade por provedor, nova tentativa com espera crescente (1 s, 2 s, 4 s…), cancelamento que interrompe a chamada em andamento e progresso por tarefa.
- **Tudo é rastreável:** cada imagem guarda o prompt final, todos os parâmetros, as referências usadas, os rótulos (produto/cor/ambiente/ângulo), o custo estimado e os avisos. É isso que permite "reutilizar configuração", comparar com o original e organizar o ZIP.

## Estrutura de pastas

| Caminho | Conteúdo |
|---|---|
| `server/index.js` | Inicia o servidor e mostra o endereço para abrir no celular |
| `server/app.js` | Todas as rotas da API |
| `server/prompt/` | Estilo fotográfico padrão, regras de fidelidade, opções de modelo, biblioteca de ambientes |
| `server/providers/` | `gemini.js`, `openai.js`, `flux.js`, `mock.js` (simulador) e `pricing.js` (custos) |
| `server/services/` | Fila, gerador, planejador de lote, imagens, biblioteca, configurações, exportação/backup |
| `public/` | Interface (Estúdio, Edição, Produção, Galeria, Biblioteca, Ajustes) |
| `test/` | Testes automatizados (`npm test`) |
| `data/` | **Seus dados**: banco, imagens, uploads. Fica fora do Git. Faça backup. |

## Modelos de IA recomendados

| Uso | Modelo recomendado | Por quê |
|---|---|---|
| **Padrão do app: fotos de moda com fidelidade** | **Gemini 3 Pro Image ("Nano Banana Pro")** | Aceita até 14 imagens de referência (roupa frente/costas, modelo, ambiente…), tem as proporções nativas 9:16 e 4:5 e chega a 2K/4K. É o melhor para manter a peça idêntica |
| Rascunhos rápidos e baratos | Gemini 2.5 Flash Image ("Nano Banana") | Cerca de 3,5× mais barato; bom para testar composição |
| Edição localizada com máscara | GPT Image 1.5 / GPT Image 1 (OpenAI) | Aceita máscara nativa e `input_fidelity: high` para preservar rosto e produto |
| Alternativa com várias referências | FLUX.2 [pro] | Até 8 referências, resultado muito natural |
| Realismo máximo sem referência | FLUX 1.1 [pro] Ultra (modo *raw*) | Visual de foto real, 4 MP |
| Ampliação simples | Local (Lanczos, grátis) | Não chama IA; para super-resolução real, use "Ampliar com IA" no Gemini Pro em 4K |

A arquitetura é plugável: para adicionar Replicate, fal.ai, Ideogram, Seedream etc., crie
`server/providers/novo.js` com `{ id, label, models, supportsMask, run() }`, registre-o em
`server/providers/index.js` e adicione os preços em `pricing.js`.

## Vídeo, textos, fundo e cores

| Função | Como funciona | Custo |
|---|---|---|
| **Vídeo** | Google **Veo 3.1** pelo Vertex AI em *modo express* (só uma chave de API, sem projeto). Formato conferido no SDK oficial `@google/genai` 3.6: `predictLongRunning` + `fetchPredictOperation`, e o vídeo volta embutido na resposta | Veo 3.1 Fast ≈ US$ 0,15/s com áudio (8 s ≈ US$ 1,20 ≈ R$ 6,50); Veo 3.1 ≈ US$ 0,40/s |
| **Textos TikTok Shop** | Gemini 2.5 Flash (ou GPT-4.1 mini) olhando a foto, com saída em JSON e regras de título | frações de centavo por texto |
| **Tirar fundo** | `@imgly/background-removal-node` roda no computador (grátis, ~4 s). Se não instalar, usa GPT Image com fundo transparente | grátis / ≈ US$ 0,25 |
| **Paleta** | k-means em espaço de cor Lab, sem o fundo (bordas), com nomes de cores do varejo brasileiro | grátis |

Observações:
- O **Sora (OpenAI)** foi descontinuado pela própria OpenAI em 24/09/2026, por isso não está no app.
- Na versão 3 do SDK do Google, a geração de vídeo saiu da API do Gemini e ficou só no Vertex AI. Por isso o vídeo usa uma chave separada (Vertex AI).
- A remoção de fundo local é uma dependência **opcional** (~280 MB). O arquivo `.npmrc` evita baixar a versão para placa de vídeo, que falha em muitos computadores.

## Custos estimados (US$ por imagem, tabela pública na época da implementação)

| Modelo | Custo aproximado |
|---|---|
| Gemini 2.5 Flash Image | $0,039 |
| Gemini 3 Pro Image (1K/2K) | $0,134 |
| Gemini 3 Pro Image (4K) | $0,24 |
| GPT Image 1.5 (retrato, alta) | ~$0,20 (média ~$0,05) |
| GPT Image 1 (retrato, alta) | ~$0,25 (média ~$0,063) |
| GPT Image 1 Mini | ~$0,05 (alta) |
| FLUX.2 [pro] | ~$0,03/MP + ~$0,015 por referência |
| FLUX Kontext [pro] / [max] | $0,04 / $0,08 |
| FLUX 1.1 [pro] Ultra | $0,06 |

**Exemplo real de lote:** 1 produto × 3 cores × 2 modelos × 3 ambientes × 2 ângulos = **36 imagens**
- Gemini 3 Pro 2K: ≈ US$ 4,80 (≈ R$ 26)
- Gemini 2.5 Flash: ≈ US$ 1,40 (≈ R$ 8)
- GPT Image 1.5 alta: ≈ US$ 7,20 (≈ R$ 39)

O app mostra o custo estimado antes de cada geração e antes de cada lote. Os preços mudam: confira
sempre o painel de cobrança do provedor e ajuste `server/providers/pricing.js` se precisar.

## Dependências

| Pacote | Para quê |
|---|---|
| `express` | Servidor HTTP e API |
| `multer` | Receber uploads de fotos |
| `sharp` | Recorte de proporção, máscaras, miniaturas, ampliação |
| `archiver` | ZIP organizado e backup (em fluxo, sem estourar memória) |
| `adm-zip` | Ler o ZIP ao importar um backup |
| `dotenv` | Ler o arquivo `.env` |

Requisito: **Node.js 22.13 ou mais novo** (por causa do SQLite embutido).

## Sobre "sem censura"

O Ateliê usa sempre o **nível de filtro mais permissivo que cada provedor oferece oficialmente**
(`moderation: low` na OpenAI, `BLOCK_ONLY_HIGH` no Gemini, `safety_tolerance` alto no FLUX). Isso já
evita a maior parte dos bloqueios indevidos em fotos de lingerie, pijama, moda praia e provador. As
políticas de uso de cada provedor continuam valendo, e o app não tenta contorná-las. Quando um
provedor recusa um pedido, a mensagem aparece em português na tarefa para você reformular. Todas as
modelos descritas são sempre adultas.

## Etapas de implementação e testes

1. **Base:** configuração, banco, chaves criptografadas. Testado: chave mascarada e criptografada.
2. **Prompt e biblioteca:** estilo light & airy, fidelidade, avisos de vista traseira, 33 ambientes e 5 modelos iniciais. Testado.
3. **Provedores:** Gemini, OpenAI e FLUX com o formato exato de cada API. Testados com respostas simuladas: cabeçalhos, proporções, referências, máscara, polling e erros recuperáveis.
4. **Fila e lote:** combinações, simultaneidade, nova tentativa, cancelamento. Testados de ponta a ponta.
5. **Edição:** máscara (pixels fora da área preservados), ampliação, vistas. Testados.
6. **Exportação:** ZIP por produto/cor/ambiente/ângulo, backup e importação em outra instalação. Testados.
7. **Interface:** todas as telas abertas num navegador real (computador e celular), geração e edição com pincel pela interface, sem erros no console.

8. **Vídeo, textos, fundo, paleta e campanhas:** formato do Veo (pedido, consulta, vídeo embutido, filtro), formato dos textos no Gemini e na OpenAI, limpeza do título, remoção de fundo real, detecção de cor e vídeos no backup e no ZIP. Testado.

Rode `npm test` a qualquer momento para conferir tudo (42 testes).
