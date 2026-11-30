-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "patientId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "status" TEXT NOT NULL,
    "endReason" TEXT,
    "activeSeconds" INTEGER NOT NULL DEFAULT 0,
    "language" TEXT NOT NULL,
    "engineState" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'web',
    "callId" TEXT,
    "callData" TEXT,
    CONSTRAINT "Session_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Session" ("activeSeconds", "endReason", "endedAt", "engineState", "id", "language", "patientId", "startedAt", "status") SELECT "activeSeconds", "endReason", "endedAt", "engineState", "id", "language", "patientId", "startedAt", "status" FROM "Session";
DROP TABLE "Session";
ALTER TABLE "new_Session" RENAME TO "Session";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
