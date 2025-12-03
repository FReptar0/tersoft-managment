-- AlterTable
ALTER TABLE "activities" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "client_contacts" ADD COLUMN     "deletedAt" TIMESTAMP(3);
