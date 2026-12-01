# One image for every backend process (gateway and the four services).
#
# They share a workspace of packages, so building them together is simpler
# and faster than five near-identical images, and one image means one thing to
# pull and one set of dependencies to patch. Which process runs is decided by
# the working directory and command in docker-compose.prod.yml.
#
# This keeps the full dependency tree (dev tooling included) because the
# Prisma CLI is needed at runtime to apply migrations. Slimming it is a later,
# separate optimisation.

FROM node:22-bookworm-slim AS build
WORKDIR /app

# Dependency layer first, so a source-only change does not reinstall.
COPY package.json package-lock.json turbo.json tsconfig.base.json ./
COPY gateway/package.json gateway/
COPY packages/contracts/package.json packages/contracts/
COPY packages/platform/package.json packages/platform/
COPY services/catalogue/package.json services/catalogue/
COPY services/identity/package.json services/identity/
COPY services/inventory/package.json services/inventory/
COPY services/partner/package.json services/partner/
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
# Prisma's migration engine links against OpenSSL, which the slim base lacks.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Symlinked workspace packages survive a directory copy.
COPY --from=build --chown=node:node /app /app
USER node
# Overridden per process by `working_dir` and `command` in compose.
WORKDIR /app/gateway
CMD ["node", "dist/main.js"]
