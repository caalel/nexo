ALTER TABLE "application"
ADD COLUMN "lastEventSequence" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lastEventAt" TIMESTAMP(3),
ADD COLUMN "timeZone" TEXT NOT NULL;

ALTER TABLE "application_note" ADD COLUMN "sequence" INTEGER NOT NULL;

CREATE UNIQUE INDEX "application_note_applicationId_sequence_key"
ON "application_note"("applicationId", "sequence");
