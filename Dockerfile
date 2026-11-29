FROM node:22-alpine

WORKDIR /app
COPY package.json index.html build.mjs ./
COPY styles ./styles
COPY src ./src
COPY server ./server

RUN mkdir -p /app/server/data && chown -R node:node /app
USER node

ENV PORT=4173
ENV HOST=0.0.0.0
EXPOSE 4173

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4173/health || exit 1

CMD ["node", "server/index.js"]
