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
RUN mkdir -p /data/files && chown node:node /data/files \
 && printf '#!/bin/sh\nexec node /app/dist/bootstrap.mjs "$@"\n' > /usr/local/bin/whitespring-bootstrap \
 && chmod 755 /usr/local/bin/whitespring-bootstrap
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
