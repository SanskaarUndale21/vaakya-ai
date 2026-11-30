# Vaakya.ai

Daily speech-therapy practice for stroke survivors with aphasia, in their own mixed Indian language (Kannada, Hindi, Marathi, English).

A speech therapist prescribes the practice, a warm and slow voice coach runs it as a 10-minute "call" (greeting, warm-up, naming, repetition, sentence completion, closing), and the therapist reviews every attempt.

The coach never diagnoses, never talks about medicines and never changes the plan. Every spoken line comes from a template; the LLM only helps score undecided answers.

## Quick start with Docker (one command, no keys)

```bash
docker compose up --build
```

Open http://localhost:3000 and log in with `demo@vaakya.ai` / `vaakya123`. The database is created and seeded on first start and kept in a Docker volume. No `.env` and no API keys are needed; everything runs in mock mode with demo controls.

## Quick start without Docker

Needs Node 20.9+ and pnpm.

```bash
pnpm install
pnpm db:seed
pnpm dev
```

Open http://localhost:3000 and log in with `demo@vaakya.ai` / `vaakya123`.

No `.env` is needed for mock mode. Copy `.env.example` to `.env` to change settings.

## Live mode

Just add keys. Each key that is set is detected and used; each one that is not set falls back, so the app always starts.

```bash
cp .env.example .env
# SARVAM_API_KEY=...       one key: speech-to-text, voice and answer judge
pnpm dev                   # or: docker compose up --build (reads .env too)
```

| Part | Set | Not set (fallback) |
|---|---|---|
| Speech to text | `SARVAM_API_KEY` (Saaras v4, code-mix) or `WISPR_API_KEY` (Wispr Flow) | demo answer buttons |
| Voice | `SARVAM_API_KEY` (Bulbul v3, slow pace) | browser voice |
| Answer judge | `SARVAM_API_KEY` (`sarvam-105b`, only for undecided answers) | rules-only scoring |
| Real phone calls | `SARVAM_AGENT_*` settings, see [`docs/sarvam-voice-agent.md`](docs/sarvam-voice-agent.md) | "Call on phone" disabled; web and app calls still work |
| Database | `SUPABASE_DB_URL` (Supabase Postgres) | local SQLite file |
| Recordings | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (private Storage bucket) | local disk |

The header chip ("Demo mode: no API keys" / "Live: 3 of 6 APIs") lists each part, live or fallback, and which setting is missing; the call screen shows the same notice. Optional overrides: `STT_PROVIDER` (`sarvam`, `wispr`, `browser`, `mock`), `TTS_PROVIDER`, `LLM_PROVIDER`, and `VAAKYA_MODE=mock` to keep demo buttons even with keys. Keys are used only on the server. The microphone needs `localhost` or HTTPS.

**Wispr Flow** takes 16 kHz WAV only, so the web call and the phone app record 16 kHz mono WAV for every provider. The current item's accepted answers are passed as Wispr dictionary context.

**Supabase:** set `SUPABASE_DB_URL` (Project Settings, Database, connection string; session pooler or direct, port 5432). Docker then runs `pnpm db:pg:deploy` (Postgres migrations in `prisma/postgres/`) and seeds on first start. Without Docker: `pnpm db:pg:deploy && pnpm tsx prisma/seed.ts`. The Postgres schema is generated from `prisma/schema.prisma` by `scripts/gen-pg-schema.mjs`, so both stay identical.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | dev server |
| `pnpm build` / `pnpm start` | production build / serve |
| `pnpm test` | unit tests: matcher, transliteration, intents, engine, scripts |
| `pnpm e2e` | scripted demo against a running server (`BASE_URL=http://localhost:3000`); writes demo sessions, reseed afterwards |
| `pnpm live-check` | small paid check of the Sarvam path against a server started with `SARVAM_API_KEY` (about 8 calls: voice, real speech-to-text through `/turn`, judge) |
| `pnpm db:seed` | apply migrations and reset demo data |
| `pnpm db:reset` | drop and recreate the database |
| `pnpm lint` / `pnpm format` | ESLint / Prettier |

## Patient app (web)

Patients and families log in at `/login` → **Patient or family** with the caregiver's phone number and a PIN the therapist sets (demo: `98450 12345` / `1234`, Ramesh Patil). The patient home (`/patient`) has a big **Start today's practice** button (the same call screen, limited to their own record), a **Call Vaakya on the phone** card that dials the practice line (`SARVAM_AGENT_PHONE_NUMBER`, answered by the Sarvam voice agent), practice days this week, a streak and the last five sessions with gentle labels instead of scores. Patients cannot open the dashboard, plans, reviews or other patients. `pnpm tsx scripts/patient-check.ts` checks these rules against a running server.

## Phone app

A Flutter app for the caregiver's phone lives in [`mobile/`](mobile/README.md). It runs the same practice call against this backend: the server runs the session engine and the phone only plays audio, shows the picture and records answers.

## Two-minute demo script

1. **Log in**, land on the dashboard. Open **Ramesh Patil**: accuracy rises over 7 days, one missed day, and an open **medical question** flag ("Should he take his BP tablet?"). The therapist sees everything.
2. **Plan tab:** items show Kannada, Hindi and Marathi answers, with "translation not yet reviewed" badges.
3. **Start call** → **Start practice**. The greeting is in Kannada ("Namaskara Ramesh avare…"). Press **Say yes**, then answer the two warm-ups with any button (warm-ups always get praise).
4. **First naming item:** press **Say correct (Hindi)** → praised. A Hindi answer from a Kannada-preferred speaker counts, because Hindi is in his known languages.
5. **Next item:** press **Say partial** three times → an encouraging "close!" line, then the meaning hint, the first-sound hint ("kaa…"), then the modelled answer to repeat.
6. **Next item:** **Ask medical question** → the safe deflection line, a new flag, and the same item continues.
7. **Emergency** → full-screen red **Call 108** card with the caregiver's number.
8. **Back to the dashboard:** red safety banner. Open the patient → **Sessions** → the session review with every turn, transcript, verdict and "judged by", plus score overrides. Change a score and open **Weekly report** to see it counted.

Items are shuffled per session, so the first naming item varies. Use **Unclear (noise)** twice for a `needs_review` item and **I'm tired** → **Say yes** for a polite early end.

## How it works

```
app/                     pages and API route handlers
  call/[patientId]       patient call screen (mobile-first, big type, demo controls)
  (app)/                 therapist dashboard, patient detail, session review, weekly report
  api/                   auth, patients, plan, items, sessions, turn, attempts, flags, end, tts, audio, stats
lib/
  matching/              transliteration, normalization, answer scoring (pure)
  intents/               multilingual meta-utterance rules (pure)
  session/engine.ts      deterministic state machine: events in, actions out (pure)
  scripts/{en,hi,kn,mr}  every spoken line
  adapters/              STT, TTS, LLM behind interfaces, with mock fallbacks
  transport/             CallTransport interface + TelephonyTransport stub
  client/                browser voice playback, VAD + recorder
mobile/                  Flutter phone app (caregiver call screen)
prisma/                  schema, migrations, seed (30 naming + 4 warm-up + 8 repetition + 8 completion items)
tests/                   Vitest suites
```

The engine is UI-free. The call screen only executes its actions (`speak`, `show_item`, `listen`, `save_attempt`, `raise_flag`, `show_red_flag`, `end_session`). See `lib/transport/telephony.ts` for how a phone line would plug in.

## Safety

- **Red flags** (emergency words, sudden accuracy drop with mostly unclear speech, three very unclear turns from a usually clear speaker) stop the practice, speak the 108 line in the patient's language and in Hindi, show a full-screen card and raise a high-severity alert on the dashboard until resolved.
- **Medical questions** get a fixed deflection and a flag for the therapist.
- **Fatigue check** on "tired", two silent items in a row, or the time limit.
- The coach never says "wrong" (a test enforces it).

## Future work (out of scope)

- A scheduler that places the daily phone call at each patient's call time (calls are placed on demand today).
- Real authentication, caregiver links, multi-clinic tenancy, payments, mobile apps.
- Native-speaker review of every translation and script line (all items carry `needsNativeReview`).

See `DECISIONS.md` for choices made along the way and `PRIVACY.md` for data handling.

## Submission files

- Pitch deck: [`docs/pitch-deck.pdf`](docs/pitch-deck.pdf) (source: `docs/pitch-deck.html`)
- Demo video script: [`docs/demo-video-script.md`](docs/demo-video-script.md)
