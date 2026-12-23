# Install with Bun, build and run on Node LTS (decision: product/plans/primer-llancament/decisions/02-*.md)
# Nuxt builds on Node, not on Bun's runtime: that and leaving out the server's source maps (nuxt.config.ts) take the peak
# from 6.7 GB to about 3 GB, so building on the machine that also serves the app does not starve it; `nice` leaves it
# the CPU as well.
FROM node:26.13.0-trixie-slim AS build
COPY --from=oven/bun:1.4.4-slim /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
ENV NUXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts
COPY . .
RUN nice -n 19 node node_modules/nuxt/bin/nuxt.mjs prepare && nice -n 19 bun run build

# Typst CLI (Apache-2.0), pinned and checked, for invoice and quote PDFs (accounting 09, accounting-invoicing OR-5).
# Fetched and unpacked in a throwaway stage: only the static musl binary reaches the runtime image. Changing
# TYPST_VERSION needs the two checksums of that release (`gh release view v<version> --repo typst/typst --json assets`).
FROM node:26.13.0-trixie-slim AS typst
ARG TARGETARCH
ARG TYPST_VERSION=0.15.1
ARG TYPST_SHA256_AMD64=a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c
ARG TYPST_SHA256_ARM64=5aa8d74a3d906e60ea12a66ac2f37f8eef1b14cbad7182a745e393a10c23dcee
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl xz-utils && rm -rf /var/lib/apt/lists/* \
 && case "${TARGETARCH:-amd64}" in \
      amd64) arch=x86_64; sum="$TYPST_SHA256_AMD64" ;; \
      arm64) arch=aarch64; sum="$TYPST_SHA256_ARM64" ;; \
      *) echo "no Typst build for ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
 && curl -fsSL -o /tmp/typst.tar.xz "https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-${arch}-unknown-linux-musl.tar.xz" \
 && echo "${sum}  /tmp/typst.tar.xz" | sha256sum -c - \
 && tar -xJf /tmp/typst.tar.xz -C /tmp \
 && install -m 755 "/tmp/typst-${arch}-unknown-linux-musl/typst" /usr/local/bin/typst \
 && /usr/local/bin/typst --version

FROM node:26.13.0-trixie-slim AS runtime
ENV NODE_ENV=production \
    NUXT_TELEMETRY_DISABLED=1 \
    HOST=0.0.0.0 \
    PORT=3000 \
    FILES_DIR=/data/files \
    MIGRATIONS_DIR=/app/migrations \
    TYPST_BIN=/usr/local/bin/typst \
    PDF_ASSETS_DIR=/app/pdf
WORKDIR /app
COPY --from=build --chown=node:node /app/.output ./.output
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server/database/migrations ./migrations
# Invoice PDFs: the template and its fonts (read at runtime, outside the server bundle) and the Typst binary.
COPY --from=build --chown=node:node /app/server/pdf ./pdf
COPY --from=typst /usr/local/bin/typst /usr/local/bin/typst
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
