# syntax=docker/dockerfile:1

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# The commit being built, shown in Settings and /api/health. CI passes it: .git isn't copied in.
ARG GIT_SHA=""
ENV GIT_SHA=$GIT_SHA
# Builds the Next.js app and bundles the custom server (server.ts) to dist/server.mjs
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# su-exec: the entrypoint starts as root only to make the mapped /data folder writable.
RUN apk add --no-cache su-exec \
 && addgroup -S app && adduser -S app -G app \
 && mkdir /data && chown app:app /data
COPY --from=prod-deps --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/package.json /app/next.config.ts ./
COPY --from=build --chown=app:app /app/.next ./.next
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/dist ./dist
# SQL migrations, applied automatically on startup (src/db/prepare.ts); drizzle-pg is the
# old Postgres schema, used once when moving a 1.x install over.
COPY --from=build --chown=app:app /app/drizzle ./drizzle
COPY --from=build --chown=app:app /app/drizzle-pg ./drizzle-pg
COPY --chmod=755 deploy/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# Database, profile photos and daily backups. Map it to a folder on the host. (No VOLUME:
# an anonymous volume would hide a missing mapping, which src/db/prepare.ts checks for.)
ENV DATABASE_PATH=/data/screen-clash.db
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/server.mjs"]
