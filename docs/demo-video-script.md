# Demo video script (under 3 minutes)

Record the screen at http://localhost:3000 after `docker compose up --build`. Speak over it. Times are targets.

**0:00 to 0:20 · Problem**
"After a stroke, many people lose some of their speech. Recovery needs daily practice, but in small-town India patients see a speech therapist once a week at best, and apps are English-only. Vaakya.ai gives them a daily practice call in their own mixed language."

**0:20 to 0:50 · Therapist dashboard**
- Log in as `demo@vaakya.ai` / `vaakya123`.
- Dashboard: three patients, today's status, 7-day sparkline.
- Open Ramesh Patil: accuracy rising over the week, one missed day, the open medical-question flag ("Should he take his BP tablet?").
- Plan tab: items with Kannada, Hindi and Marathi answers and the "translation not yet reviewed" badge.

**0:50 to 2:10 · The practice call (Ramesh, Kannada)**
- Click **Start call**, then **Start practice**. Greeting plays in Kannada.
- **Say yes**, then answer both warm-ups with **Say correct (Hindi)**.
- First naming item: **Say correct (Hindi)**. "Ramesh's main language is Kannada, but he also knows Hindi, so a Hindi answer counts."
- Next item: **Say partial** three times. Point out the ladder: encouragement, meaning hint, first sound, then "say it with me".
- Next item: **Ask medical question**. "It never answers medical questions. It deflects, flags it for the therapist, and carries on."
- **Emergency**. The red "Call 108" screen with the caregiver's number.

**2:10 to 2:45 · Back on the dashboard**
- Red safety banner at the top.
- Open the new session: every attempt with what the coach said, the transcript, the verdict, which hint was needed.
- Override one score, open **Weekly report**, show it counted. Click **Print / Save as PDF**.

**2:45 to 3:00 · Close**
"It also runs as a Flutter phone app for the caregiver. With one Sarvam key it listens, speaks and judges answers live, and it can ring the caregiver's real phone through a Sarvam voice agent. Supabase is optional. With no keys at all it runs fully in demo mode on local storage, and the header chip shows exactly that. Vaakya.ai: daily speech practice, in their own language."

Tip: before recording, reset the demo data with `docker compose exec web pnpm tsx prisma/seed.ts`.
