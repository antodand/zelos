FROM node:24-bookworm@sha256:6b33b0be1647d1a577f9cebb6c8fc2587cc02c98c9956af8d0289df1791a3d10 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts && npm rebuild better-sqlite3 argon2
COPY . .
RUN ZELOS_BUILD_VERSION="$(node -p 'require("./package.json").version')" npm run build

FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS runtime
LABEL org.opencontainers.image.title="Zelos" org.opencontainers.image.version="0.1.1"
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 ZELOS_DB_PATH=/app/data/zelos.sqlite
COPY --from=build /app/package.json /app/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts \
    && install -d -m 0700 -o node -g node /app/data \
    && touch /app/data/.volume
COPY --from=build /app/node_modules/better-sqlite3/build/ ./node_modules/better-sqlite3/build/
COPY --from=build /app/node_modules/argon2/ ./node_modules/argon2/
COPY --from=build /app/build ./build
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/scripts/maintenance.ts /app/scripts/migrate.ts ./scripts/
COPY --from=build /app/scripts/bootstrap-token.ts ./scripts/bootstrap-token.ts
COPY --from=build /app/src/lib/server/origin.ts ./src/lib/server/origin.ts
COPY --from=build /app/src/lib/server/auth/store.ts ./src/lib/server/auth/store.ts
COPY --from=build /app/src/lib/server/db/connection.ts /app/src/lib/server/db/migrations.ts /app/src/lib/server/db/schema.ts /app/src/lib/server/db/restore.ts /app/src/lib/server/db/backups.ts /app/src/lib/server/db/export.ts ./src/lib/server/db/
COPY LICENSE ./LICENSE
USER node
EXPOSE 3000
CMD ["sh", "-ec", "umask 077; node scripts/migrate.ts; exec node build"]
