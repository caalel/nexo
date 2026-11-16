ALTER TABLE "application_status_history" ADD COLUMN "sequence" INTEGER NOT NULL;

CREATE UNIQUE INDEX "application_status_history_applicationId_sequence_key"
ON "application_status_history"("applicationId", "sequence");
