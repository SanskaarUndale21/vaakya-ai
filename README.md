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
# fill in whichever keys you have, e.g.
# SARVAM_API_KEY=...   ANTHROPIC_API_KEY=...  LLM_MODEL=<model id>
pnpm dev                     # or: docker compose up --build (reads .env too)
```

| Service | Key set | Key not set |
|---|---|---|
| Speech to text | `SARVAM_API_KEY` (Saaras), else `OPENAI_API_KEY` (Whisper): live microphone | demo answer buttons |
| Voice | `SARVAM_API_KEY` (Bulbul), else `ELEVENLABS_API_KEY` | browser voice |
| Answer judge | `ANTHROPIC_API_KEY` + `LLM_MODEL` | rules-only scoring |

The header chip ("Demo mode: no API keys" / "Live: 2 of 3 APIs") shows which services are live and which key is missing; the call screen shows the same notice. Optional overrides: `STT_PROVIDER`, `TTS_PROVIDER`, `LLM_PROVIDER`, and `VAAKYA_MODE=mock` to keep demo buttons even with keys. Keys are used only in server route handlers. The microphone needs `localhost` or HTTPS.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | dev server |
| `pnpm build` / `pnpm start` | production build / serve |
| `pnpm test` | unit tests: matcher, transliteration, intents, engine, scripts |
| `pnpm e2e` | scripted demo against a running server (`BASE_URL=http://localhost:3000`); writes demo sessions, reseed afterwards |
| `pnpm db:seed` | apply migrations and reset demo data |
| `pnpm db:reset` | drop and recreate the database |
| `pnpm lint` / `pnpm format` | ESLint / Prettier |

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

- Real phone calls (Exotel / Twilio media streams via `TelephonyTransport`) and a scheduler for daily call times.
- Real authentication, caregiver links, multi-clinic tenancy, payments, mobile apps.
- Native-speaker review of every translation and script line (all items carry `needsNativeReview`).

See `DECISIONS.md` for choices made along the way and `PRIVACY.md` for data handling.

## Submission files

- Pitch deck: [`docs/pitch-deck.pdf`](docs/pitch-deck.pdf) (source: `docs/pitch-deck.html`)
- Demo video script: [`docs/demo-video-script.md`](docs/demo-video-script.md)
