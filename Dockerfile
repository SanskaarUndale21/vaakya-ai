# Vaakya.ai web app + API. Starts in mock mode: no API keys or .env needed.
FROM node:24-bookworm-slim

# Build tools are a fallback for better-sqlite3 if its prebuilt binary is unavailable.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts prisma.postgres.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
RUN CI=true pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

ENV NODE_ENV=production \
    DATABASE_URL=file:/app/data/vaakya.db \
    AUDIO_STORAGE_DIR=/app/data/audio \
    PORT=3000
EXPOSE 3000

# Apply migrations (Supabase Postgres if SUPABASE_DB_URL is set, else local SQLite),
# seed demo data only on first start, then serve.
CMD ["sh", "-c", "mkdir -p /app/data && if [ -n \"$SUPABASE_DB_URL\" ]; then pnpm db:pg:deploy; else pnpm prisma migrate deploy; fi && pnpm tsx prisma/seed.ts --if-empty && pnpm next start -H 0.0.0.0 -p 3000"]
