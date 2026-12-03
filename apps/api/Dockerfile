# Build from the repository root: docker build -f apps/api/Dockerfile -t nexo-api:local .
FROM node:24.22.1-bookworm-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

FROM base AS system-sources

COPY scripts/licenses/debian.sh /tmp/nexo-debian-sources.sh
RUN sh /tmp/nexo-debian-sources.sh

FROM base AS manifests

RUN npm install --global npm@11.21.1 && npm cache clean --force

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json

FROM manifests AS build

RUN npm ci --workspace @nexo/api --include-workspace-root=false --ignore-scripts

COPY apps/api/ ./apps/api/
RUN npm run build --workspace @nexo/api \
    && find apps/api/dist -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.tsbuildinfo' \) -delete

FROM manifests AS production-dependencies

# Keep required peers (including TypeScript); exclude optional integrations and Prisma CLI.
RUN npm ci --workspace @nexo/api --include-workspace-root=false --omit=dev --omit=optional --ignore-scripts \
    && mkdir -p apps/api/node_modules

FROM build AS migrations

COPY --from=system-sources /usr/share/nexo/sources/ /usr/share/nexo/sources/
COPY LICENSE /app/LICENSE
COPY apps/api/third-party-licenses.txt /app/third-party-licenses.txt
ENV HOME=/tmp
WORKDIR /app/apps/api
USER node
CMD ["node", "../../node_modules/prisma/build/index.js", "migrate", "deploy"]

FROM base AS runtime

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=system-sources /usr/share/nexo/sources/ /usr/share/nexo/sources/
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=production-dependencies /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=production-dependencies /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY LICENSE ./LICENSE

WORKDIR /app/apps/api
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
