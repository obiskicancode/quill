
FROM node:22-alpine AS base

ENV NEXT_TELEMETRY_DISABLED=1

# Runtime compatibility libraries
RUN apk add --no-cache \
    libc6-compat \
    libstdc++

# Install dependencies
FROM base AS deps

WORKDIR /app

# Fallback toolchain for native modules without a matching prebuild.
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    linux-headers

# Enable pnpm via Corepack
RUN corepack enable pnpm

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# Build the application
FROM base AS builder

WORKDIR /app

RUN corepack enable pnpm

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SITE_NAME
ARG STORAGE_ORACLE_BRAND_BASE_URL
ARG STORAGE_ORACLE_ROOMS_BASE_URL
ARG STORAGE_ORACLE_GALLERY_BASE_URL

ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_NAME=$NEXT_PUBLIC_SITE_NAME
ENV STORAGE_ORACLE_BRAND_BASE_URL=$STORAGE_ORACLE_BRAND_BASE_URL
ENV STORAGE_ORACLE_ROOMS_BASE_URL=$STORAGE_ORACLE_ROOMS_BASE_URL
ENV STORAGE_ORACLE_GALLERY_BASE_URL=$STORAGE_ORACLE_GALLERY_BASE_URL

RUN pnpm build

FROM builder AS migrator

WORKDIR /app

# Standalone background process. tsx resolves the application's TypeScript aliases.
FROM base AS worker

WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=deps --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --chown=nextjs:nodejs package.json tsconfig.json ./
COPY --chown=nextjs:nodejs config ./config
COPY --chown=nextjs:nodejs constants ./constants
COPY --chown=nextjs:nodejs db ./db
COPY --chown=nextjs:nodejs lib ./lib
COPY --chown=nextjs:nodejs types ./types
COPY --chown=nextjs:nodejs schemas ./schemas
COPY --chown=nextjs:nodejs scripts/background-worker.ts scripts/check-operations.ts scripts/resume-background-task.ts ./scripts/

USER nextjs
CMD ["node", "--import", "tsx", "scripts/background-worker.ts"]

# Production runtime
FROM base AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3002
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public

COPY --from=builder --chown=nextjs:nodejs \
    /app/.next/standalone ./

COPY --from=builder --chown=nextjs:nodejs \
    /app/.next/static ./.next/static

USER nextjs

EXPOSE 3002

CMD ["node", "server.js"]
