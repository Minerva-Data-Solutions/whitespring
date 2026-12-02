# Build with Bun, run on Node LTS (decision: product/plans/primer-llancament/decisions/02-*.md)
FROM oven/bun:1.4.4-slim AS build
WORKDIR /app
ENV NUXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts
COPY . .
RUN bunx nuxt prepare && bun run build

FROM node:26.13.0-trixie-slim AS runtime
ENV NODE_ENV=production \
    NUXT_TELEMETRY_DISABLED=1 \
    HOST=0.0.0.0 \
    PORT=3000 \
    FILES_DIR=/data/files \
    MIGRATIONS_DIR=/app/migrations
WORKDIR /app
COPY --from=build --chown=node:node /app/.output ./.output
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server/database/migrations ./migrations
# The Codex CLI (Apache-2.0), pinned, for the assistant's optional «your own ChatGPT» way (agent-chat 08). It only runs
# when CODEX_ENABLED=on and ENCRYPTION_KEY are set; build with --build-arg CODEX_VERSION= to leave it out.
# Codex is a native binary that trusts the system's CA store, which the slim image lacks (Node brings its own): without
# ca-certificates every turn fails with «workspace routing discovery failed».
ARG CODEX_VERSION=0.172.0
RUN if [ -n "$CODEX_VERSION" ]; then \
      apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* \
      && npm install -g --no-audit --no-fund "@openai/codex@${CODEX_VERSION}" && npm cache clean --force; \
    fi
RUN mkdir -p /data/files && chown node:node /data/files \
 && printf '#!/bin/sh\nexec node /app/dist/bootstrap.mjs "$@"\n' > /usr/local/bin/whitespring-bootstrap \
 && printf '#!/bin/sh\nexec node /app/dist/vapid.mjs "$@"\n' > /usr/local/bin/whitespring-vapid \
 && chmod 755 /usr/local/bin/whitespring-bootstrap /usr/local/bin/whitespring-vapid
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
