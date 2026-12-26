# SvelteKit 3.1 requires Node >= 22.17 (its `engines`).
FROM node:22.22-slim AS builder
WORKDIR /app

ENV PUPPETEER_SKIP_DOWNLOAD=1

# The same version as package.json's packageManager; the lockfile + the overrides in
# pnpm-workspace.yaml are written for it (pnpm 9 does not read workspace-file
# overrides, so a frozen install with pnpm 9 would fail as out-of-sync).
RUN npm install -g pnpm@12.10.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

FROM node:22.22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=1 \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    PORT=8080

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        chromium \
        ca-certificates \
        fonts-liberation \
        fonts-dejavu-core \
        libnss3 \
        libatk-bridge2.0-0 \
        libxkbcommon0 \
        libgbm1 \
        libxcomposite1 \
        libxdamage1 \
        libxrandr2 \
        libxshmfence1 \
        libcups2 \
        libdrm2 \
        libpango-1.0-0 \
        libcairo2 \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@12.10.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/build ./build

EXPOSE 8080
CMD ["node", "build"]
