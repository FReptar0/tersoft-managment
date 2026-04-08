-- AlterTable
ALTER TABLE "roles" ADD COLUMN "receivesWeeklySummary" BOOLEAN NOT NULL DEFAULT false;

-- Set receivesWeeklySummary=true for SuperAdmin, Admin, and Supervisor roles
UPDATE "roles" SET "receivesWeeklySummary" = true WHERE "slug" IN ('superadmin', 'admin', 'supervisor');
