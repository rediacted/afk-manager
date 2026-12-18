FROM node:22-bookworm

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY index.html favicon.svg manifest.webmanifest ./
COPY src ./src
COPY server ./server

RUN mkdir -p /app/data && chown -R node:node /app
USER node

ENV PORT=3000
ENV DATA_DIR=/app/data
EXPOSE 3000
# Do not add a Docker VOLUME line: Railway rejects it; mount a Railway volume instead.

CMD ["node", "server/index.js"]
