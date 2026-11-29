# Vaakya.ai

Voice practice coach for stroke survivors with aphasia, in their own mixed Indian language (Kannada, Hindi, Marathi, English). A speech therapist prescribes the practice, the voice coach runs it as a "call", and the therapist reviews every attempt.

> Work in progress. Setup and demo script are filled in as milestones land.

## Quick start (mock mode, no API keys)

```bash
pnpm install
cp .env.example .env   # optional, defaults are mock mode
pnpm db:seed
pnpm dev
```

Open http://localhost:3000 and log in with `demo@vaakya.ai` / `vaakya123`.

## Scripts
- `pnpm dev`: dev server
- `pnpm build`: production build
- `pnpm test`: unit tests (Vitest)
- `pnpm db:seed`: apply migrations and reseed demo data
- `pnpm db:reset`: drop and recreate the database

See `DECISIONS.md` and `PRIVACY.md`.
