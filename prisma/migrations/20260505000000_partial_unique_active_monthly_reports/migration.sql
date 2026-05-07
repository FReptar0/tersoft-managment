-- Replace the full unique constraint over (consultantId, clientId, projectId, month, year)
-- with a partial unique index that only enforces uniqueness on non-deleted rows.
--
-- Background: the previous full unique constraint did not distinguish soft-deleted
-- rows, which caused INSERTs to fail with P2002 even when the only existing row
-- with the same key was already soft-deleted. Prisma cannot express partial
-- unique indexes (WHERE clause) in @@unique, so this is managed manually here.

-- IF EXISTS guards both possible names: the constraint name Prisma would have
-- generated for an @@unique, and any equivalently-named index. Safe to re-run.
ALTER TABLE "monthly_reports"
  DROP CONSTRAINT IF EXISTS "monthly_reports_consultantId_clientId_projectId_month_year_key";

DROP INDEX IF EXISTS "monthly_reports_consultantId_clientId_projectId_month_year_key";

CREATE UNIQUE INDEX "monthly_reports_active_unique"
  ON "monthly_reports" ("consultantId", "clientId", "projectId", "month", "year")
  WHERE "deletedAt" IS NULL;
