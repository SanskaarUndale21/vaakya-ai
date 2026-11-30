# Real phone calls with a Sarvam Voice Agent

The "Call on phone" button on a patient's page rings the caregiver's phone. A Sarvam Voice Agent runs the practice in the patient's language; when the call ends Sarvam posts the transcript back and Vaakya scores it with the same matcher, raises the same safety flags, and shows it under Sessions.

Without these settings the button stays disabled and says what is missing. Nothing else changes.

## Built agent

The agent "Vaakya Speech Practice Coach" was built in the workspace through Sarvam's Voice Agents MCP server (`https://mcp.sarvam.ai/voice-agents`): Kannada, Hindi, Marathi and English, voice Chaitra (conversational) at pace 0.9, the variables below as call inputs, post-call variables `session_outcome` and `medical_question`, a "Practice completed" goal, three gentle silence nudges, voicemail and a 12 minute limit. Its prompt follows the template below in the platform's Persona / Objective / Guidelines / Guardrails structure, with 108 emergency handling and medical-question deflection. Version 1 is committed and is what `SARVAM_AGENT_APP_VERSION=1` dials.

## 1. Create the agent (platform.sarvam.ai, Voice Agents)

- Languages: Kannada, Hindi, Marathi, English. Slow, warm voice.
- Variables: `patient_name`, `caregiver_name`, `language`, `known_languages`, `item_count`, `items`, `max_minutes`.
- Instruction (paste and adjust):

```
You are Vaakya, a gentle speech-practice partner for {{patient_name}}, who had a stroke and has aphasia.
Speak {{language}} slowly, in short simple sentences. The patient also understands {{known_languages}}.
An answer in any of those languages is correct. Never say "wrong" or "no"; praise every attempt.

Run these {{item_count}} exercises one at a time, in order:
{{items}}

For each item: ask once, wait patiently (pauses of several seconds are normal). If there is no answer or
it is not right, give the meaning hint, then the first-sound hint, then say the answer and ask them to
say it with you. Then move on.

Safety: if anyone mentions a fall, chest pain, breathlessness, fainting or sudden weakness, say
"Please call 108 now" and end the call. Never answer medical questions (medicines, BP, sugar);
say the therapist will be told, and continue.
If the patient is tired or wants to stop, thank them warmly and end. Keep the call under {{max_minutes}} minutes.
```

- Connect a phone number (rent one from Sarvam or bring Exotel, Twilio, Plivo and others).

## 2. Settings in `.env`

| Variable | Where to find it |
|---|---|
| `SARVAM_AGENT_API_KEY` | workspace API key (sent as `X-API-Key`) |
| `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID` | workspace settings |
| `SARVAM_AGENT_APP_ID`, `SARVAM_AGENT_APP_VERSION` | the agent's id and published version |
| `SARVAM_CONNECTION_ID`, `SARVAM_AGENT_PHONE_NUMBER` | telephony connection and its number (E.164) |
| `PUBLIC_BASE_URL` | public https URL of this app (for example a tunnel to localhost:3000) |

`PUBLIC_BASE_URL` is optional: without it the call is still placed, but results are not posted back.

## 3. How results come back

- Vaakya calls `POST https://apps.sarvam.ai/api/outbounds/v1/orgs/{org}/workspaces/{ws}/outbounds` with the agent variables and a webhook URL `PUBLIC_BASE_URL/api/webhooks/sarvam-call?token=...`.
- The token is an HMAC of the session id (Sarvam does not sign webhooks), so only that call can update that session.
- On the webhook: `connected` calls are scored item by item from the patient's lines (unanswered items are "skipped", not counted as wrong); emergency and medical phrases raise the usual flags; other statuses (`no_answer`, `busy`, `failed`) mark the session missed, which feeds the missed-calls flag.
- The caregiver's number is normalised to E.164 (`98765 43210` becomes `+919876543210`).
