CREATE TYPE "ApplicationStatus" AS ENUM ('AWAITING_RESPONSE', 'IN_PROGRESS', 'OFFER_RECEIVED', 'REJECTED', 'WITHDRAWN', 'HIRED', 'NO_RESPONSE');

CREATE TABLE "application" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "company" TEXT,
    "url" TEXT,
    "appliedAt" DATE NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'AWAITING_RESPONSE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "application_status_history" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "fromStatus" "ApplicationStatus" NOT NULL,
    "toStatus" "ApplicationStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_status_history_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "application_status_history_distinct_statuses_check" CHECK ("fromStatus" <> "toStatus")
);

CREATE TABLE "application_note" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_note_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "application_userId_createdAt_id_idx" ON "application"("userId", "createdAt", "id");
CREATE INDEX "application_status_history_applicationId_createdAt_id_idx" ON "application_status_history"("applicationId", "createdAt", "id");
CREATE INDEX "application_note_applicationId_createdAt_id_idx" ON "application_note"("applicationId", "createdAt", "id");

ALTER TABLE "application" ADD CONSTRAINT "application_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_status_history" ADD CONSTRAINT "application_status_history_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_note" ADD CONSTRAINT "application_note_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
