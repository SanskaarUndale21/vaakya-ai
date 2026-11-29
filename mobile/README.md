# Vaakya phone app (Flutter)

The caregiver's practice-call app for Android and iOS. It talks to the Vaakya.ai web backend in this repo.

The session engine runs on the server (`POST /api/sessions/[id]/events`): the phone sends a recorded answer or a demo-button press, the server transcribes, scores and steps the same engine the web uses, saves everything, and replies with what the phone should do next (speak, show a picture, listen, show the red "Call 108" screen). The phone holds no API keys.

## Run it

1. Start the backend from the repo root: `docker compose up --build` (or `pnpm dev -H 0.0.0.0`).
2. Run the app:
   ```bash
   cd mobile
   flutter pub get
   flutter run            # or: flutter build apk --debug
   ```
3. On the login screen set the server address:
   - Android emulator: `http://10.0.2.2:3000`
   - Real phone on the same Wi-Fi: `http://<your computer's IP>:3000`
4. Log in with `demo@vaakya.ai` / `vaakya123`, pick a patient, tap **Start practice**.

With the backend in mock mode the call screen shows the same 12 demo buttons as the web. In live mode it records with the microphone, detects the end of an answer after 2.5 s of quiet (aphasia patients pause mid-word), and uploads the clip.

## Notes
- Plain HTTP is allowed for the local prototype server (`usesCleartextTraffic`, iOS local networking). Use HTTPS for anything real.
- Voice: server TTS when the backend has a provider key, otherwise the phone's own text-to-speech at a slow rate.
- On Windows, `android/gradle.properties` sets `kotlin.incremental=false` because a project on `D:` with the pub cache on `C:` breaks Kotlin's incremental cache.
