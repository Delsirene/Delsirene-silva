# Imagem para publicar o Ateliê Lumi (Render, Railway, Fly.io, VPS…).
# Os dados (banco, fotos, uploads) ficam em /data: monte um disco permanente nesse caminho.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# INCLUIR_FUNDO_LOCAL=1 instala a remoção de fundo local (~280 MB, precisa de ~1 GB de RAM).
# Sem ela, "Tirar fundo" usa a IA da OpenAI.
ARG INCLUIR_FUNDO_LOCAL=0
COPY scripts ./scripts
RUN npm ci && INCLUIR_FUNDO_LOCAL=$INCLUIR_FUNDO_LOCAL node scripts/enxugar.js && npm cache clean --force
COPY server ./server
COPY public ./public
COPY docs ./docs
ENV NODE_ENV=production DATA_DIR=/data PORT=3333
EXPOSE 3333
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
