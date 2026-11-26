ALTER TABLE "application" ADD COLUMN "resumeId" TEXT;

CREATE INDEX "application_resumeId_idx" ON "application"("resumeId");

ALTER TABLE "application" ADD CONSTRAINT "application_resumeId_fkey"
FOREIGN KEY ("resumeId") REFERENCES "resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;
