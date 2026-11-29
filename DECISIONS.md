# Decisions

Choices made where the spec was ambiguous or where the stack had to bend.

## Stack
- **Next.js 16.4 (App Router).** Route `params`, `cookies()` are async. Route protection lives in `proxy.ts` (Next 16 renamed middleware to proxy).
- **Prisma 7 with the better-sqlite3 driver adapter.** Prisma 7 no longer ships the Rust query engine; SQLite goes through `@prisma/adapter-better-sqlite3`. The client is generated into `lib/generated/prisma` (gitignored, regenerated on `postinstall`).
- **`DATABASE_URL="file:./prisma/dev.db"`** instead of `file:./dev.db`. With driver adapters the path resolves from the process working directory (project root), so the explicit `prisma/` keeps the file where the spec wants it.
- **shadcn/ui on the Radix base, "nova" preset**, recoloured to deep teal on warm off-white.
- **Zod 4, Vitest 5, Recharts 3.**

## Naming
- The LLM adapter is called `AnthropicLLM` and selected with `LLM_PROVIDER=anthropic` (the spec used the product name). Project rule: the assistant product name must not appear in code, commits or docs. The model id string required by the API lives in one config constant.

## Data model additions
- `Item.englishName`: needed for the LLM judge prompt, dashboard labels and reports without parsing JSON.
- `Patient.recordingConsent`: stores the consent checkbox from patient creation (section 13).
- Cascade deletes on child rows so "Delete all patient data" is a single delete.
