# API interna do Ateliê Lumi

Tudo que a interface faz passa por esta API, então o Claude Code (ou qualquer automação, como
um fluxo de produção de vídeos) pode controlar o Ateliê sozinho.

- **Base:** `http://localhost:3333/api` (ou o endereço onde o Ateliê estiver rodando)
- **Formato:** JSON (`content-type: application/json`), exceto uploads (multipart).
- **Autenticação:** se o servidor tiver `APP_TOKEN` no `.env`, envie
  `Authorization: Bearer SEU_TOKEN` (ou `?token=SEU_TOKEN` em links de arquivos).
- **Gerações são assíncronas:** cada pedido vira um **lote** com uma ou mais **tarefas** na fila.
  Acompanhe por `GET /api/batches/:id`, ou envie `?wait=1` para a resposta só voltar quando
  terminar (limite padrão de 300 s, ajustável com `&timeout=600`).

---

## Fluxo rápido para o Claude Code

```bash
# 1) Enviar a foto da roupa
curl -F kind=roupa -F files=@vestido-frente.jpg http://localhost:3333/api/assets
# → {"assets":[{"id":"a_1f2e...", ...}]}

# 2) Gerar e esperar terminar
curl -X POST "http://localhost:3333/api/generate?wait=1" -H 'content-type: application/json' -d '{
  "params": {
    "provider": "gemini", "model_id": "gemini-3-pro-image-preview",
    "aspect": "9:16", "resolution": "2K",
    "refs": { "roupa": ["a_1f2e..."] },
    "environmentId": "amb_...",
    "model": { "framing": "pescoco", "view": "frente", "pose": "espelho" },
    "userPrompt": "selfie no espelho mostrando o caimento"
  },
  "variations": 2
}'
# → {"batch": {"id":"b_...", "done": true, "jobs":[{"image_id":"i_...", ...}]}}

# 3) Baixar a imagem
curl -o foto.png http://localhost:3333/api/images/i_.../file
```

---

## Parâmetros de geração (`params`)

| Campo | Tipo | Descrição |
|---|---|---|
| `provider` | `gemini` \| `openai` \| `flux` \| `mock` | Provedor de IA (`mock` = simulador gratuito, sem IA, para testes) |
| `model_id` | texto | Ex.: `gemini-3-pro-image-preview`, `gemini-2.5-flash-image`, `gpt-image-1.5`, `gpt-image-1`, `flux-2-pro`, `flux-kontext-pro`, `flux-pro-1.1-ultra` |
| `aspect` | `9:16` (padrão), `4:5`, `1:1`, `16:9`, `3:4`, `2:3`, `4:3`, `3:2`, `21:9` | Proporção |
| `quality` | `baixa` \| `media` \| `alta` | Qualidade (OpenAI) |
| `resolution` | `1K` \| `2K` \| `4K` | Resolução (Gemini Pro e FLUX.2) |
| `seed` | inteiro | Semente para reproduzir resultados (variações usam seed+1, +2…) |
| `userPrompt` | texto | Pedido livre (pode ser em português) |
| `promptOverride` | texto | Substitui o prompt automático inteiro |
| `photoStyle` | `light_airy` (padrão), `daylight`, `pastel`, `iphone`, `editorial`, `golden`, `catalogo` | Estilo fotográfico |
| `refs` | objeto | Referências por papel (veja abaixo). Os valores são IDs de upload (`a_...`) ou de imagens geradas (`i_...`) |
| `modelId` | ID | Modelo salvo na biblioteca (atributos + fotos do rosto/corpo) |
| `model` | objeto | Atributos da modelo (sobrepõem os da modelo salva) |
| `environmentId` | ID | Ambiente salvo na biblioteca |
| `environment` | `{name, description, custom:{furniture, decor, curtains, floor, rug, lighting, palette}}` | Ambiente avulso ou personalização |
| `product` | `{name, color:{name, hex}, recolor, notes}` | Produto e cor (`recolor: true` recolore a peça da foto) |
| `locks` | `{modelo, roupa, ambiente, iluminacao, pose, enquadramento}` | Características travadas |
| `folder_id` | ID | Pasta onde salvar |

**Papéis de referência (`refs`):** `roupa` (frente), `roupa_costas`, `roupa_lateral`, `roupa_detalhe`,
`modelo`, `ambiente`, `acessorios`, `calcados`, `estilo`, `produto`.

**Atributos da modelo (`model`):** veja `GET /api/meta` → `options`. Principais:
`bodyType`, `height`, `proportions[]`, `skinTone`, `hairColor`, `hairLength`, `hairStyle`, `makeup`,
`age`, `pose`, `framing` (`pescoco`, `queixo`, `corpo_inteiro`, `meio_corpo`, `tres_quartos`, `detalhe`),
`view` (`frente`, `costas`, `lateral`, `tres_quartos`), `footwear`, `accessories[]`, `extra`.

---

## Endpoints

### Informações e configurações
| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/health` | Status e tamanho da fila (sem token) |
| GET | `/api/meta` | Todas as opções, proporções, provedores, modelos, ferramentas e preços |
| GET | `/api/settings` | Ajustes + status das chaves (mascaradas) |
| PUT | `/api/settings` | Altera ajustes (`defaultProvider`, `concurrency`, `maxAttempts`, `usdToBrl`, …) |
| PUT | `/api/settings/keys` | `{provider, key}`: salva a chave criptografada (`key: ""` remove) |

### Referências (uploads)
| POST | `/api/assets` | multipart `files` (vários) + `kind`; ou JSON `{dataUrl}` → `{assets:[{id}]}` |
|---|---|---|
| GET | `/api/assets/:id/file` · `/thumb` | Arquivo original / miniatura |

### Gerar e editar
| Método | Rota | Corpo |
|---|---|---|
| POST | `/api/preview` | `{params}` → prompt final, avisos de fidelidade e custo estimado (não gera) |
| POST | `/api/generate` | `{params, variations (1–10), name}` → lote |
| POST | `/api/edit` | `{params: {sourceImageId, tool, toolOptions, mask?, refs?, locks?, provider…}, variations}` |
| POST | `/api/edit/angles` | `{params: {sourceImageId, refs:{roupa_costas}}, views?}` → frente, costas e lateral de uma vez |

**Ferramentas de edição (`tool`) e `toolOptions`:**

| tool | Para quê | toolOptions |
|---|---|---|
| `provador` | Provador virtual | `fit` (envie `refs.roupa`) |
| `cor` | Trocar a cor da roupa | `color`, `hex`, `target` |
| `modelo` | Trocar a modelo | `modelDesc` (ou `refs.modelo`) |
| `ambiente` | Trocar o ambiente | `envDesc` (ou `refs.ambiente`) |
| `acessorios` | Trocar acessórios | `accessories` |
| `pose` | Alterar a pose | `pose` |
| `angulo` | Frente/costas/lateral | `view` (`frente`, `costas`, `lateral`) |
| `catalogo` | Remover a modelo (catálogo) | `mode`: `ghost` (manequim invisível) ou `flatlay` |
| `remover` | Remover objeto | `object` (+ `mask` recomendado) |
| `substituir` | Substituir objeto | `object`, `replacement` (+ `mask`) |
| `local` | Edição só na área selecionada | `instructions` + `mask` obrigatório |
| `ampliar` | Ampliar resolução | `method`: `local` (grátis, 2×) ou `ia`; `factor` |
| `anatomia` | Corrigir mãos/dedos/membros | `instructions` |
| `embalado` | Produto embalado | `packaging` |
| `video` | Preparar quadro inicial p/ vídeo | `instructions` |
| `livre` | Edição livre | `instructions` |

**Máscara (`mask`):** ID de um upload PNG do mesmo formato da imagem, **branco = área a editar**,
preto = manter. Envie com `POST /api/assets` (`{dataUrl: "data:image/png;base64,..."}`).
Fora da máscara, os pixels originais são preservados exatamente, seja qual for o provedor.

### Produção em lote
| Método | Rota | Corpo / descrição |
|---|---|---|
| POST | `/api/batches/plan` | `{plan}` → total de combinações, custo estimado, avisos (não gera) |
| POST | `/api/batches` | `{plan, name}` → cria o lote e enfileira tudo |
| GET | `/api/batches` | Lista os lotes com progresso |
| GET | `/api/batches/:id` | Lote com todas as tarefas (status, tentativas, erro, `image_id`) |
| POST | `/api/batches/:id/cancel` | Cancela pendentes e interrompe as em andamento |
| POST | `/api/batches/:id/retry` | Recoloca na fila as que falharam ou foram canceladas |
| GET | `/api/batches/:id/zip` | ZIP organizado `produto/cor/ambiente/angulo/…png` (+ `?approved=1` só aprovadas, `?exclude_rejected=1`) |
| GET | `/api/jobs/:id` · POST `/cancel` · POST `/retry` | Uma tarefa |
| GET | `/api/events` | Eventos ao vivo (Server-Sent Events) de cada tarefa |

```json
{
  "plan": {
    "base": { "provider": "gemini", "model_id": "gemini-3-pro-image-preview", "aspect": "9:16",
              "photoStyle": "light_airy", "model": { "framing": "pescoco" }, "locks": { "roupa": true } },
    "product": {
      "name": "Conjunto Lia",
      "refs": { "roupa": ["a_frente"], "roupa_costas": ["a_costas"] },
      "colors": [
        { "name": "Rosa", "hex": "#F4C2D7", "original": true },
        { "name": "Lilás", "hex": "#C8A2C8" },
        { "name": "Preto", "refs": { "roupa": ["a_preto_frente"] } }
      ]
    },
    "colors": [0, 1],
    "modelIds": ["mod_..."], "environmentIds": ["amb_...", "amb_..."],
    "views": ["frente", "costas"], "poses": ["em_pe_natural", "espelho"], "variations": 1,
    "folder_id": "f_..."
  }
}
```
Uma cor com fotos próprias usa essas fotos. Uma cor sem foto e sem `original: true` é recolorida
pela IA a partir da foto original, e o lote recebe um aviso sobre isso.

### Galeria e pastas
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/images` | Filtros: `folder` (ID ou `none`), `q`, `review` (`pendente`/`aprovada`/`rejeitada`), `favorite=1`, `batch`, `project`, `provider`, `kind`, `ids=a,b`, `limit`, `offset`, `order=asc` |
| GET | `/api/images/:id` | Metadados completos (incluindo `params` para recuperar a configuração) |
| GET | `/api/images/:id/file` · `/thumb` | PNG (`?download=1`) / miniatura |
| GET | `/api/images/:id/compare` | Imagem + fotos originais do produto usadas |
| PATCH | `/api/images/:id` | `{review, favorite, folder_id, note, tags}` |
| DELETE | `/api/images/:id` | Exclui |
| POST | `/api/images/bulk` | `{ids, action: move\|review\|favorite\|delete, value}` |
| GET | `/api/images/zip` | ZIP com os mesmos filtros de `/api/images` |
| GET/POST/PUT/DELETE | `/api/folders[/:id]` | Pastas `{name, color}` |

### Biblioteca
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/items?type=ambiente\|modelo\|produto\|prompt\|predefinicao` | Filtros `q`, `favorite=1`, `category` |
| POST | `/api/items` | `{type, name, category, data, favorite}` |
| GET/PUT/DELETE | `/api/items/:id` | Ler, editar, excluir |
| POST | `/api/items/:id/duplicate` | Duplicar |
| POST | `/api/environments/random` | `{count, category}` → ideias de ambientes inéditos (não salva) |

Formato de `data`: **ambiente** `{description, custom, refs[]}` · **modelo** `{attrs, refs[]}` ·
**produto** `{notes, refs:{roupa…}, colors:[{name, hex, original, refs}]}` · **prompt** `{text}`.

### Vídeos (Google Veo, a partir de fotos)
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/videos/preview` | `{params}` → prompt do vídeo e custo estimado |
| POST | `/api/videos` | `{imageIds: [...], params, variations, name}` → lote com um vídeo por foto (aceita `?wait=1`) |
| GET | `/api/videos` | Filtros `folder`, `batch`, `review`, `favorite=1`, `source` (ID da foto), `q`, `ids` |
| GET | `/api/videos/:id` · `/file` (`?download=1`) | Metadados / MP4 |
| PATCH / DELETE | `/api/videos/:id` | `{review, favorite, folder_id, note}` / excluir |
| GET | `/api/videos/zip` | ZIP com os mesmos filtros |

`params` do vídeo: `provider` (`veo` ou `mock-video`), `model_id` (`veo-3.1-fast-generate-001`, `veo-3.1-generate-001`, …),
`duration` (4, 6 ou 8), `aspect` (`9:16` ou `16:9`), `resolution` (`720p`/`1080p`), `audio` (true/false),
`movement` (`girar`, `maos_tecido`, `caminhar`, `espelho`, `costas`, `ajustar`, `sentar`, `detalhe`, `brisa`, `pose_troca`),
`camera` (`fixa`, `iphone`, `aproximar`, `orbita`), `speech` (fala da modelo em português), `userPrompt`, `seed`.
A foto vira o primeiro quadro (recortada no formato exato) e o prompt exige que a peça continue idêntica.
O Veo é chamado pelo **Vertex AI em modo express** e precisa da chave `vertex` (Ajustes ou `VERTEX_API_KEY`).
O ZIP de um lote (`/api/batches/:id/zip`) inclui os vídeos (.mp4) junto com as fotos.

### Textos para TikTok Shop
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/copy` | `{imageId, productName, color, notes, sizes, price, tone (fofo/elegante/direto/amiga), provider (auto/gemini/openai/mock)}` → salva e devolve `item.data.texts` |
| GET | `/api/copy?imageId=` | Textos já criados (de uma foto ou todos) |

`texts` traz: `titulo` (até 120 caracteres, sem emojis nem palavras promocionais), `titulos_alternativos`, `descricao`,
`destaques`, `legenda`, `hashtags`, `ganchos`, `roteiro` e `palavras_chave`. A IA é instruída a nunca inventar
material, medidas ou detalhes que não estejam na foto ou nos dados informados.

### Tirar fundo
Use `POST /api/edit` com `tool: "fundo"` e `toolOptions: { method: "local" | "ia", background: "transparente" | "branco" | "#HEX", shadow: true|false }`.
`local` roda no próprio computador, é grátis e preserva a pessoa e a peça pixel a pixel. `ia` usa a OpenAI.
`GET /api/capabilities` → `{ localBackgroundRemoval: true|false }`.

### Paleta de cores da peça
| POST | `/api/palette` | `{assetId | imageId, count}` → `{colors: [{hex, name, percent}]}`, ignorando o fundo e com nomes em português (Lilás, Rosa bebê, Off-white…) |
|---|---|---|

### Campanhas
Itens da biblioteca com `type: "campanha"` e `data: { studio: {...ajustes do Estúdio}, batch: { modelIds, envs, views, poses, variations, base }, notes }`.
Use as rotas `/api/items` normalmente.

### Backup
| GET | `/api/backup/export` | ZIP com banco, ajustes e todas as imagens (`?files=0` = só dados) |
|---|---|---|
| POST | `/api/backup/import` | multipart `file` (.zip ou .json); mescla sem apagar nada |

---

## Status das tarefas
`pendente` → `processando` → `concluido` | `erro` | `cancelado`.
Erros temporários (limite de uso 429, instabilidade 5xx, rede) são repetidos automaticamente com
espera crescente, até `maxAttempts` (padrão 3). Recusas por política de conteúdo do provedor e chaves
inválidas não são repetidas.
