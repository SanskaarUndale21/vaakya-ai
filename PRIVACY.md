# Privacy and data handling

Vaakya.ai handles voice recordings and health-adjacent data of stroke survivors. The prototype follows these rules.

## What is stored
- **Database (SQLite, `prisma/dev.db`):** therapist account, patient profile, practice plan, sessions, attempts, transcripts, scores and safety flags.
- **Audio (`AUDIO_STORAGE_DIR`, default `./storage/audio`):** one short recording per patient turn, only when the patient/caregiver consent box was ticked at patient creation. File names are 32 random hex characters. Patient names never appear in file names or URLs.
- **TTS cache (`./storage/tts-cache`):** synthesized coach lines, keyed by a hash. These are generic script lines (they may include the patient's honorific name in the greeting).

## Who can see it
- Every page and API route checks the signed session cookie and that the patient belongs to the logged-in therapist.
- Recordings are streamed by `/api/audio/[file]` only to the therapist who owns the patient. There is no public URL.

## What leaves the machine
- **Mock mode (default):** nothing. No API keys, no network calls, browser voice only.
- **Live mode:** the current turn's audio goes to Sarvam (or Wispr Flow if chosen) for speech-to-text, coach lines go to Sarvam for voice, and only undecided answers or unusual utterances (plus the target word list) go to Sarvam's chat model. API keys stay on the server; the browser never sees them.
- **Phone calls:** the caregiver's phone number, the patient's honorific name and the day's practice items go to Sarvam Voice Agents, which places the call; Sarvam returns the call transcript to our webhook.
- **Supabase (optional):** when configured, the database and recordings live in your Supabase project instead of this machine. Recordings go to a private bucket and are only served through the owner-checked `/api/audio` route.
- The VAD model and onnxruntime files are served from our own origin (`/vad`), not a CDN.
- No analytics, trackers or third-party scripts.

## Logs
- Server logs record error types only, never transcripts or patient names.

## Deletion
- The patient edit page has **Delete all patient data**, behind a confirmation dialog. It deletes the patient, plan, sessions, attempts, turns, flags and every stored recording for that patient.

## Not yet done (needed before real patients)
- Real authentication (SSO, password reset, 2FA), encryption at rest, audit logs, data retention limits, a data processing agreement with each provider, and DPDP Act 2023 compliance review.
