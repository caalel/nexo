# Build from the repository root; API requests use the runtime browser origin.
FROM node:24.22.1-bookworm-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c AS build

WORKDIR /app
RUN npm install --global npm@11.21.1 && npm cache clean --force

COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json
RUN npm ci --workspace @nexo/web --include-workspace-root=false --ignore-scripts

COPY apps/web/ ./apps/web/
RUN npm run build --workspace @nexo/web

FROM nginx:1.30.8-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3 AS base

FROM base AS system-sources

COPY scripts/licenses/alpine.sh /tmp/nexo-alpine-sources.sh
RUN sh /tmp/nexo-alpine-sources.sh

FROM base AS runtime

COPY --from=system-sources /usr/share/nexo/sources/ /usr/share/nexo/sources/
COPY --from=build /usr/share/common-licenses/ /usr/share/common-licenses/

RUN rm /usr/share/nginx/html/50x.html /etc/nginx/conf.d/default.conf
COPY apps/web/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/apps/web/dist/ /usr/share/nginx/html/
COPY LICENSE /usr/share/nginx/html/LICENSE

USER nginx
EXPOSE 8080
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
