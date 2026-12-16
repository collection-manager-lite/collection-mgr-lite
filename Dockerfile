# Collection Manager Lite: one image with the staff app (Node), PostgreSQL
# and Caddy (automatic HTTPS). All state lives under /data.
#
#   docker compose up -d        (see docker-compose.yml and docs/install.md)

# Base images are pinned by digest so a build always uses the images that were tested;
# Dependabot (.github/dependabot.yml) proposes updates (security review L5, the Team).
ARG NODE_IMAGE=node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb

# ---- Build -----------------------------------------------------------------
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY app/package.json app/package-lock.json ./
COPY app/collection-mgr/package.json collection-mgr/
COPY app/website/package.json website/
COPY app/packages/db/package.json packages/db/
RUN --mount=type=secret,id=ca,required=false \
    NODE_EXTRA_CA_CERTS=/run/secrets/ca npm ci --no-audit --no-fund
COPY app/ ./
# The website is built at run time by Publish website; this build only checks the templates compile.
RUN npm run build -w collection-mgr && npm run build -w website && rm -rf website/dist website/.astro
RUN npm prune --omit=dev --no-audit --no-fund

FROM caddy:2@sha256:ba5419d52b77fc3e52d78418342ed27f009d9d36dbae790d12a5dfbbde1b4ab7 AS caddy
FROM ${NODE_IMAGE} AS node

# ---- Runtime ---------------------------------------------------------------
FROM postgres:16-bookworm@sha256:cd0e9518bda5f2ea667ff84d22795d089720c883f288e215d97ce57437e8ef37
ARG APP_VERSION=0.1.0
ENV APP_VERSION=${APP_VERSION} \
    NODE_ENV=production \
    DATA_DIR=/data \
    MEDIA_DIR=/data/media \
    PORT=3000 \
    XDG_CACHE_HOME=/tmp/cache
# XDG_CACHE_HOME gives fontconfig (used by sharp to draw sample image text) a
# writable cache, so it does not warn "No writable cache directories".

# poppler-utils makes the first page preview of PDF attachments (pdftoppm, pdfinfo),
# ffmpeg takes poster frames from videos, unzip unpacks full backups on restore,
# fonts-dejavu-core gives the drawn sample images (cml-seed-images) their lettering.
RUN apt-get update \
 && apt-get install -y --no-install-recommends poppler-utils ffmpeg unzip fonts-dejavu-core \
 && rm -rf /var/lib/apt/lists/*

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=caddy /usr/bin/caddy /usr/local/bin/caddy
RUN useradd --system --home-dir /opt/cml --shell /usr/sbin/nologin cml

WORKDIR /opt/cml
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/collection-mgr/package.json ./collection-mgr/package.json
COPY --from=build /app/collection-mgr/build ./collection-mgr/build
COPY --from=build /app/collection-mgr/scripts/recover.ts /app/collection-mgr/scripts/seed.ts /app/collection-mgr/scripts/seed-images.ts ./collection-mgr/scripts/
COPY --from=build /app/collection-mgr/src/lib/numbering.ts /app/collection-mgr/src/lib/csv.ts /app/collection-mgr/src/lib/sample-image.ts ./collection-mgr/src/lib/
COPY --from=build /app/collection-mgr/seed ./collection-mgr/seed
COPY --from=build /app/website ./website
COPY LICENSE ./LICENSE
COPY docker/Caddyfile docker/entrypoint.sh ./docker/
COPY docker/cml-recover docker/cml-seed docker/cml-seed-images docker/cml-restore /usr/local/bin/
RUN chmod +x ./docker/entrypoint.sh /usr/local/bin/cml-recover /usr/local/bin/cml-seed /usr/local/bin/cml-seed-images /usr/local/bin/cml-restore

VOLUME ["/data"]
EXPOSE 80 443
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/opt/cml/docker/entrypoint.sh"]
