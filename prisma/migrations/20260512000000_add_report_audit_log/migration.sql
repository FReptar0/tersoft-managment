-- ADR-0005 phase A — additive migration. Adds the report_audit_log table
-- and the ReportAuditAction enum. Pure expand; no existing data touched.
-- See docs/adr/0005-report-mutation-audit-log.md.

CREATE TYPE "ReportAuditAction" AS ENUM (
  'CREATED',
  'RESTORED',
  'UPDATED',
  'PERIOD_CHANGED',
  'PUBLISHED',
  'UNPUBLISHED',
  'SOFT_DELETED'
);

CREATE TABLE "report_audit_log" (
  "id"        TEXT NOT NULL,
  "reportId"  TEXT NOT NULL,
  "userId"    TEXT NOT NULL,
  "action"    "ReportAuditAction" NOT NULL,
  "payload"   JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "report_audit_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "report_audit_log_reportId_createdAt_idx"
  ON "report_audit_log" ("reportId", "createdAt");

CREATE INDEX "report_audit_log_userId_idx"
  ON "report_audit_log" ("userId");

ALTER TABLE "report_audit_log"
  ADD CONSTRAINT "report_audit_log_reportId_fkey"
  FOREIGN KEY ("reportId") REFERENCES "monthly_reports"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "report_audit_log"
  ADD CONSTRAINT "report_audit_log_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
