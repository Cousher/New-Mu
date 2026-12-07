# Requires Node >= 22.13.0 for native node:sqlite (WAL)
FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json* index.html sw.js build.mjs ./
COPY public ./public
COPY assets ./assets
COPY vendor ./vendor
COPY shared ./shared
COPY styles ./styles
COPY src ./src
COPY server ./server

RUN mkdir -p /app/server/data && chown -R node:node /app
USER node

ENV NODE_ENV=production_strict
ENV PORT=4173
ENV HOST=0.0.0.0
EXPOSE 4173

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4173/health || exit 1

CMD ["node", "server/index.js"]
