# Ateliê Lumi: notas para o Claude Code

- App de geração e edição de imagens de moda. Interface e mensagens sempre em **português brasileiro**.
- Rodar: `npm start` (porta 3333). Testes: `npm test`. Sem build no frontend (módulos ES puros em `public/js`).
- Controle por API: veja `docs/API.md`. Para testar sem custo, use `provider: "mock"`.
- Prompts de imagem são montados em inglês em `server/prompt/builder.js`. O estilo padrão (light & airy, luz natural, pele natural) e as regras de fidelidade ao produto são requisitos centrais da dona: não enfraqueça essas regras.
- Novos provedores: arquivo em `server/providers/` + registro em `index.js` + preço em `pricing.js` + teste em `test/providers.test.js`.
- Dados do usuário ficam em `data/` (fora do Git). Nunca apague essa pasta.
- Toda mudança deve manter `npm test` passando.
