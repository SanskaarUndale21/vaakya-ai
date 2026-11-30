# Decisions

Choices made where the spec was ambiguous or where the stack had to bend.

## Stack
- **Next.js 16.4 (App Router).** Route `params`, `searchParams` and `cookies()` are async. Route protection lives in `proxy.ts` (Next 16 renamed middleware to proxy); it is only an optimistic cookie check, every page and route verifies the signed cookie and patient ownership itself.
- **`cacheComponents` turned off.** The scaffold enabled it. Every page is per-therapist SQLite data behind a login, so nothing can be prerendered and the extra Suspense plumbing bought nothing.
- **Prisma 7 with the better-sqlite3 driver adapter.** Prisma 7 ships no Rust engine; SQLite goes through `@prisma/adapter-better-sqlite3`. The client is generated into `lib/generated/prisma` (gitignored, regenerated on `postinstall`).
- **`DATABASE_URL="file:./prisma/dev.db"`** instead of `file:./dev.db`. With driver adapters the path resolves from the project root, so the explicit `prisma/` keeps the file where the spec wants it. Code falls back to this value when no `.env` exists, so a fresh clone works without copying `.env.example`.
- **shadcn/ui on the Radix base, "nova" preset**, recoloured to deep teal on warm off-white. Zod 4, Vitest 5, Recharts 3.

## Providers
- Providers are auto-detected from the keys present (no key, no call; that service falls back), matching the hackathon rule that the app must start with no keys. `*_PROVIDER` vars only override.
- **Sarvam only.** One `SARVAM_API_KEY` drives speech-to-text, voice and the answer judge (`sarvam-105b` via `/v1/chat/completions`, JSON mode, reasoning off, 5 s timeout, no retries). Indic-first models for an Indic-language product, one vendor, one bill. Any judge failure keeps the rules verdict.
- **Wispr Flow** is an optional speech-to-text (`WISPR_API_KEY`). Its REST API wants base64 16 kHz WAV, so clients record 16 kHz mono WAV (web: decode and resample with OfflineAudioContext; Flutter: `AudioEncoder.wav`). Trade-off: Wispr is a dictation engine that may tidy disfluencies, which can hide partial attempts, so Sarvam stays the default.
- **Phone calls** use Sarvam Voice Agents (Instant Outbound API) instead of our own media-stream bridge: Sarvam runs the live conversation, we send the day's items as agent variables and score the transcript from the result webhook with the same matcher and safety rules. Unanswered items are `skipped`, not wrong. The webhook is authenticated by an HMAC token in its URL because Sarvam does not sign webhooks.
- **Supabase is optional.** `SUPABASE_DB_URL` switches Prisma to a Postgres client generated from the same schema (`scripts/gen-pg-schema.mjs`, `prisma.postgres.config.ts`, migrations in `prisma/postgres/migrations`). `SUPABASE_URL` plus the service-role key moves recordings to a private Storage bucket over its REST API. Without them: local SQLite and disk, so the no-keys start rule holds.

## Data model additions
- `Session.channel` (`web`, `app`, `phone`), `Session.callId` (Sarvam attempt id) and `Session.callData` (phone-call transcript and status as JSON).
- `Item.englishName`: needed for the judge prompt, dashboard labels and reports.
- `Patient.recordingConsent`: the consent checkbox (section 13). Audio is only stored when it is true.
- Cascade deletes on child rows so "Delete all patient data" is one delete plus audio cleanup.
- `Turn.verdict` can also be `"meta"`: used for utterances about the session (medical question, tired, repeat, caregiver) so they are not mistaken for unclear answers in review.

## Session engine
- **The engine runs in the browser**, the server runs STT, intent and matching (`/turn`). The engine accepts the server's match and intent when present and computes them with the same pure functions when absent (tests, consent and fatigue questions).
- **Turns are written with their attempt** (`/attempts`), not by `/turn`, because only the engine knows what the coach said and how the item ended. Trade-off: if the browser dies mid-item, that item's turns are lost. A red flag is written to the session immediately by `/flags`, so the safety record survives.
- Phases are `IDLE, CONSENT, WARMUP, EXERCISE, FATIGUE_CHECK, RED_FLAG, ENDED`. The spec's finer states (prompt, listening, evaluating, feedback) are the action sequence inside a phase: `speak`, then `listen`, then the next event.
- **Consent:** anything that is not a clear "no" or stop counts as agreement, so hesitant but willing patients are not turned away.
- **Fatigue answer:** a reply that is neither yes nor no continues the practice; silence ends it (spec).
- **"Two silence attempts in a row"** is read as two consecutive items where every turn was silence.
- **`maxHints`** caps the hint ladder: 3 = semantic, phonemic, model. A missing cue in the data skips to the next level.
- Caregiver flag is raised once per session; the redirect is once per item, then the answer is scored.
- Repetition hints: level 1 repeats the phrase, level 2 gives the first word, level 3 "say it with me".

## Matching
- Transliteration is a hand-written Devanagari + Kannada map (no dependency handled Kannada cleanly). A test checks every native-script answer in the seed against its romanized sibling.
- Token windows are joined before phonetic folding, so split syllables ("ta wa") fold like one word.
- A transcript of only noise ("…") with low confidence is `unclear`, not `silence`, so "Unclear (noise)" behaves as the spec expects.
- First-syllable partial uses the first 2-3 folded letters and only when the attempt is shorter than the target, to avoid false partials on long unrelated words.

## Speech
- Sarvam STT uses `saaras:v4` in `codemix` mode, with `language_code=unknown` when the patient knows more than one language. Sarvam returns no per-utterance confidence; `language_probability` is used when present.
- Sarvam TTS `bulbul:v3`, speaker `priya`, pace 0.85, cached on disk by hash.
- VAD: Silero via `@ricky0123/vad-web` with `redemptionMs` 2500, assets copied to `public/vad` on install (no CDN). Falls back to an energy-threshold VAD.
- A provider whose key is missing silently drops to mock/browser, with a notice on the call screen.
- In mock mode the 12 demo buttons include **Say yes** and **Say no**, which the spec's list lacked but the consent and fatigue questions need.

## Scripts and translations
- English and Hindi scripts are complete. Kannada and Marathi only contain lines from the spec or very common phrases; everything else falls back to Hindi (spec 18). All need native-speaker review.
- Marathi naming prompt "He kaay aahe?" added alongside the spec's Kannada "Idu yenu?".

## Access
- **Patient app login** is phone number plus a 4 to 6 digit PIN (`Patient.pinHash`, bcrypt), not email and password: caregivers already know the phone, and a PIN is easy for older users. It uses its own cookie (`vaakya_patient`) signed with a separate purpose, so a patient token can never pass as a therapist token. Call-flow routes accept the owning therapist or that patient only (`requireCallAccess`); everything else stays therapist-only. Logging in as one role clears the other cookie.
- The call screen requires the therapist login. In the demo the therapist's browser runs the call; a caregiver-facing link with its own token is future work.

## Seed
- Seeded accuracy uses exact fractions of 16 items (6/16 to 11/16 = 38% to 69%) so the trend rises strictly.
