# followed this guide, adapted to sveltekit
# https://snyk.io/blog/10-best-practices-to-containerize-nodejs-web-applications-with-docker/
FROM node:18.20.6-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init
ENV ALEXANDRITE_RUN_IN_NODE=true

WORKDIR /usr/src/app

COPY package*.json ./

RUN npm ci
ENV NODE_ENV=production
COPY svelte.config.js vite.config.ts tsconfig.json ./
COPY src ./src
COPY static ./static
RUN npm run build

FROM node:18.20.6-bookworm-slim
COPY --from=build /usr/bin/dumb-init /usr/bin/dumb-init
WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci --omit=dev
USER node
COPY --chown=node:node --from=build /usr/src/app/build /usr/src/app/build

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["dumb-init", "node", "build"]


