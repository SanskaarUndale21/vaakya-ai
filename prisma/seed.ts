import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/db";
import type { Prisma } from "../lib/generated/prisma/client";
import { CATALOG, firstSyllable } from "../lib/items/catalog";
import { buildSessionItems, mulberry32, type PlanSettings } from "../lib/session/plan";
import type {
  CatalogItem,
  CompletionContent,
  Lang,
  NamingContent,
  RepetitionContent,
  WarmupContent,
} from "../lib/types";
import { pickLang } from "../lib/types";

const DAY = 24 * 60 * 60 * 1000;

function atCallTime(daysAgo: number, callTime: string): Date {
  const [h, m] = callTime.split(":").map(Number);
  const d = new Date(Date.now() - daysAgo * DAY);
  d.setHours(h, m, 0, 0);
  return d;
}

type FakeOutcome = "correct" | "partial" | "incorrect" | "needs_review";

function answerFor(item: CatalogItem, lang: Lang): string {
  if (item.type === "repetition") return pickLang((item.content as RepetitionContent).phrase, lang) ?? "";
  if (item.type === "warmup") {
    const seq = pickLang((item.content as WarmupContent).sequence, lang);
    return seq ? seq.join(" ") : "Ramesh";
  }
  const c = item.content as NamingContent | CompletionContent;
  const list = c.accepted[lang] ?? c.accepted.hi ?? c.accepted.en ?? [""];
  return list.find((w) => /^[a-z ]+$/i.test(w)) ?? list[0];
}

function promptFor(item: CatalogItem, lang: Lang): string {
  if (item.type === "repetition") return `Say after me: ${pickLang((item.content as RepetitionContent).phrase, lang)}`;
  if (item.type === "completion") return pickLang((item.content as CompletionContent).stem, lang) ?? "";
  return pickLang((item.content as NamingContent).prompt, lang) ?? "";
}

/** Write one fake completed session with roughly `accuracy` share of correct scored items. */
async function fakeSession(opts: {
  patientId: string;
  daysAgo: number;
  callTime: string;
  lang: Lang;
  plan: PlanSettings;
  accuracy: number;
  needsReviewOne?: boolean;
  medicalQuestion?: string;
}) {
  const rand = mulberry32(opts.daysAgo * 7919 + opts.patientId.length);
  const startedAt = atCallTime(opts.daysAgo, opts.callTime);
  const activeSeconds = 480 + Math.floor(rand() * 180);
  const items = buildSessionItems(opts.plan, CATALOG, opts.daysAgo * 31 + 7);
  const scored = items.filter((i) => i.type !== "warmup");
  const correctTarget = Math.round(opts.accuracy * scored.length);
  const correctIdx = new Set<number>();
  while (correctIdx.size < correctTarget) correctIdx.add(Math.floor(rand() * scored.length));

  const session = await prisma.session.create({
    data: {
      patientId: opts.patientId,
      startedAt,
      endedAt: new Date(startedAt.getTime() + activeSeconds * 1000),
      status: "completed",
      endReason: "finished",
      activeSeconds,
      language: opts.lang,
    },
  });

  let reviewUsed = false;
  for (const [n, item] of items.entries()) {
    const idx = scored.indexOf(item);
    let outcome: FakeOutcome;
    let hint = 0;
    if (item.type === "warmup") {
      outcome = "correct";
    } else if (correctIdx.has(idx)) {
      outcome = "correct";
      hint = rand() < 0.6 ? 0 : rand() < 0.6 ? 1 : 2;
    } else if (opts.needsReviewOne && !reviewUsed && rand() < 0.3) {
      outcome = "needs_review";
      reviewUsed = true;
    } else {
      outcome = rand() < 0.55 ? "partial" : "incorrect";
      hint = 3;
    }
    if (opts.needsReviewOne && !reviewUsed && n === items.length - 1 && outcome !== "correct") {
      outcome = "needs_review";
      reviewUsed = true;
      hint = 0;
    }

    const answer = answerFor(item, opts.lang);
    const turns: Omit<Prisma.TurnCreateWithoutAttemptInput, "createdAt">[] = [];
    const createdAt = new Date(startedAt.getTime() + n * 35_000);

    if (outcome === "needs_review") {
      for (let k = 0; k < 2; k++) {
        turns.push({
          hintLevel: 0, aiSaid: k === 0 ? promptFor(item, opts.lang) : "Sorry, I didn't hear clearly. Can you say it once more?",
          transcriptRaw: "…", transcriptNorm: "", sttConfidence: 0.22, matchScore: 0,
          verdict: "unclear", judgedBy: "rules", responseLatencyMs: 4200,
        });
      }
    } else {
      for (let level = 0; level <= hint; level++) {
        const last = level === hint;
        const aiSaid = level === 0 ? promptFor(item, opts.lang) : level === 1 ? "Here is a hint." : level === 2 ? `It starts with ${firstSyllable(answer)}` : `It's ${answer}. Say it with me: ${answer}.`;
        let verdict: string = "partial";
        let transcript = firstSyllable(answer).replace("…", "… ");
        if (last && outcome === "correct") { verdict = "correct"; transcript = answer; }
        else if (last && outcome === "incorrect") { verdict = rand() < 0.5 ? "silence" : "incorrect"; transcript = verdict === "silence" ? "" : "hmm woh"; }
        else if (!last && rand() < 0.3) { verdict = "silence"; transcript = ""; }
        turns.push({
          hintLevel: level, aiSaid, transcriptRaw: transcript, transcriptNorm: transcript.toLowerCase().replace(/…/g, ""),
          detectedLanguage: opts.lang, sttConfidence: verdict === "silence" ? null : 0.7 + rand() * 0.25,
          matchScore: verdict === "correct" ? 0.9 + rand() * 0.1 : verdict === "partial" ? 0.6 : 0,
          matchedAnswer: verdict === "correct" ? answer : null, matchedLanguage: verdict === "correct" ? opts.lang : null,
          verdict, judgedBy: verdict === "silence" ? "none" : "rules", intent: verdict === "silence" ? null : "answer",
          responseLatencyMs: 2000 + Math.floor(rand() * 5000),
        });
      }
    }

    // Spec: a correct answer after the model (level 3) is imitation, so it counts as partial.
    const finalScore = outcome === "correct" && hint >= 3 ? "partial" : outcome;
    await prisma.attempt.create({
      data: {
        sessionId: session.id, itemId: item.id, exerciseType: item.type, hintLevelReached: hint,
        finalScore, createdAt,
        turns: { create: turns.map((t) => ({ ...t, createdAt })) },
      },
    });

    if (opts.medicalQuestion && n === 4) {
      await prisma.attempt.update({
        where: { id: (await prisma.attempt.findFirstOrThrow({ where: { sessionId: session.id, itemId: item.id } })).id },
        data: {
          turns: {
            create: {
              hintLevel: hint, aiSaid: "That is a question for your doctor. I have noted it for your therapist.",
              transcriptRaw: opts.medicalQuestion, transcriptNorm: opts.medicalQuestion.toLowerCase(),
              sttConfidence: 0.84, verdict: "meta", judgedBy: "rules", intent: "medical_question", createdAt,
            },
          },
        },
      });
      await prisma.flag.create({
        data: {
          patientId: opts.patientId, sessionId: session.id, type: "medical_question", severity: "medium",
          message: "Caregiver asked about BP medicine during practice: should he take his BP tablet?",
          transcript: opts.medicalQuestion, createdAt,
        },
      });
    }
  }
}

async function main() {
  // Docker start-up runs with --if-empty so restarts keep the therapist's data.
  if (process.argv.includes("--if-empty") && (await prisma.therapist.count()) > 0) {
    console.log("Database already seeded, skipping.");
    return;
  }
  console.log("Clearing old data…");
  await prisma.turn.deleteMany();
  await prisma.attempt.deleteMany();
  await prisma.flag.deleteMany();
  await prisma.session.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.therapist.deleteMany();
  await prisma.item.deleteMany();

  console.log(`Seeding ${CATALOG.length} items…`);
  for (const item of CATALOG) {
    await prisma.item.create({
      data: {
        id: item.id, type: item.type, category: item.category, difficulty: item.difficulty,
        englishName: item.englishName, imageEmoji: item.imageEmoji, content: JSON.stringify(item.content),
        needsNativeReview: item.needsNativeReview,
      },
    });
  }

  const demoPin = await bcrypt.hash("1234", 10); // patient app PIN for every demo patient
  const therapist = await prisma.therapist.create({
    data: { name: "Dr. Ananya Rao", email: "demo@vaakya.ai", password: await bcrypt.hash("vaakya123", 10) },
  });

  const defaultPlan: PlanSettings = {
    warmupEnabled: true, namingCount: 8, repetitionCount: 4, completionCount: 4, difficulty: 1, itemIds: [],
  };

  const ramesh = await prisma.patient.create({
    data: {
      therapistId: therapist.id, name: "Ramesh Patil", honorificName: "Ramesh avare", age: 64,
      knownLanguages: JSON.stringify(["kn", "hi", "mr"]), preferredLanguage: "kn",
      caregiverName: "Sunita (daughter)", caregiverPhone: "+91 98450 12345", callTime: "10:00", pinHash: demoPin,
      notes: "Left MCA stroke, 4 months post. Broca-type aphasia. Belagavi. Good comprehension.",
      recordingConsent: true,
      plan: { create: { ...defaultPlan, difficulty: 2, itemIds: "[]" } },
    },
  });
  const kamala = await prisma.patient.create({
    data: {
      therapistId: therapist.id, name: "Kamala Devi", honorificName: "Kamala ji", age: 71,
      knownLanguages: JSON.stringify(["hi", "en"]), preferredLanguage: "hi",
      caregiverName: "Raj (son)", caregiverPhone: "+91 98220 55555", callTime: "11:30", pinHash: demoPin,
      notes: "Anomic aphasia, mild. Enjoys talking about cooking.", recordingConsent: true,
      plan: { create: { ...defaultPlan, itemIds: "[]" } },
    },
  });
  await prisma.patient.create({
    data: {
      therapistId: therapist.id, name: "Vithal Jadhav", honorificName: "Vithal ji", age: 58,
      knownLanguages: JSON.stringify(["mr", "hi"]), preferredLanguage: "mr",
      caregiverName: "Lata (wife)", caregiverPhone: "+91 99700 11111", callTime: "09:30", pinHash: demoPin,
      notes: "New referral. Assessment pending.", recordingConsent: true,
      plan: { create: { ...defaultPlan, itemIds: "[]" } },
    },
  });

  console.log("Seeding Ramesh's 7 days of history…");
  const rameshPlan = { ...defaultPlan, difficulty: 2 };
  const days: { daysAgo: number; acc?: number; missed?: boolean; medical?: boolean; review?: boolean }[] = [
    { daysAgo: 7, acc: 6 / 16 },
    { daysAgo: 6, acc: 7 / 16, medical: true },
    { daysAgo: 5, acc: 8 / 16 },
    { daysAgo: 4, missed: true },
    { daysAgo: 3, acc: 9 / 16, review: true },
    { daysAgo: 2, acc: 10 / 16 },
    { daysAgo: 1, acc: 11 / 16 },
  ];
  for (const d of days) {
    if (d.missed) {
      await prisma.session.create({
        data: {
          patientId: ramesh.id, startedAt: atCallTime(d.daysAgo, "10:00"), endedAt: atCallTime(d.daysAgo, "10:00"),
          status: "missed", endReason: "no_response", activeSeconds: 0, language: "kn",
        },
      });
      continue;
    }
    await fakeSession({
      patientId: ramesh.id, daysAgo: d.daysAgo, callTime: "10:00", lang: "kn", plan: rameshPlan,
      accuracy: d.acc ?? 0.5, needsReviewOne: d.review,
      medicalQuestion: d.medical ? "Should he take his BP tablet?" : undefined,
    });
  }

  console.log("Seeding Kamala's 2 days of history…");
  await fakeSession({ patientId: kamala.id, daysAgo: 2, callTime: "11:30", lang: "hi", plan: defaultPlan, accuracy: 0.5 });
  await fakeSession({ patientId: kamala.id, daysAgo: 1, callTime: "11:30", lang: "hi", plan: defaultPlan, accuracy: 0.56 });

  console.log("Done. Log in with demo@vaakya.ai / vaakya123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
