-- CreateTable
CREATE TABLE "Therapist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "therapistId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "honorificName" TEXT NOT NULL,
    "age" INTEGER NOT NULL,
    "knownLanguages" TEXT NOT NULL,
    "preferredLanguage" TEXT NOT NULL,
    "caregiverName" TEXT,
    "caregiverPhone" TEXT,
    "callTime" TEXT NOT NULL,
    "notes" TEXT,
    "recordingConsent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Patient_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "Therapist" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "patientId" TEXT NOT NULL,
    "warmupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "namingCount" INTEGER NOT NULL DEFAULT 8,
    "repetitionCount" INTEGER NOT NULL DEFAULT 4,
    "completionCount" INTEGER NOT NULL DEFAULT 4,
    "difficulty" INTEGER NOT NULL DEFAULT 1,
    "itemIds" TEXT NOT NULL DEFAULT '[]',
    "hintDelaySec" INTEGER NOT NULL DEFAULT 10,
    "maxHints" INTEGER NOT NULL DEFAULT 3,
    "sessionMaxMinutes" INTEGER NOT NULL DEFAULT 12,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Plan_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "difficulty" INTEGER NOT NULL,
    "englishName" TEXT NOT NULL,
    "imageEmoji" TEXT,
    "imageUrl" TEXT,
    "content" TEXT NOT NULL,
    "needsNativeReview" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "patientId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "status" TEXT NOT NULL,
    "endReason" TEXT,
    "activeSeconds" INTEGER NOT NULL DEFAULT 0,
    "language" TEXT NOT NULL,
    CONSTRAINT "Session_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Attempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "exerciseType" TEXT NOT NULL,
    "hintLevelReached" INTEGER NOT NULL,
    "finalScore" TEXT NOT NULL,
    "therapistScore" TEXT,
    "therapistComment" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Attempt_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Turn" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "attemptId" TEXT NOT NULL,
    "hintLevel" INTEGER NOT NULL,
    "aiSaid" TEXT NOT NULL,
    "transcriptRaw" TEXT,
    "transcriptNorm" TEXT,
    "detectedLanguage" TEXT,
    "sttConfidence" REAL,
    "matchScore" REAL,
    "matchedAnswer" TEXT,
    "matchedLanguage" TEXT,
    "verdict" TEXT NOT NULL,
    "judgedBy" TEXT NOT NULL,
    "intent" TEXT,
    "audioPath" TEXT,
    "responseLatencyMs" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Turn_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Flag" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "patientId" TEXT NOT NULL,
    "sessionId" TEXT,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "transcript" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Flag_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Flag_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Therapist_email_key" ON "Therapist"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_patientId_key" ON "Plan"("patientId");
