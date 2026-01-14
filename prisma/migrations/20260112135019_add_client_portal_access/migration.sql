-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'CLIENT';

-- AlterTable
ALTER TABLE "client_contacts" ADD COLUMN     "accessGrantedAt" TIMESTAMP(3),
ADD COLUMN     "accessRevokedAt" TIMESTAMP(3),
ADD COLUMN     "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "client_contacts_userId_key" ON "client_contacts"("userId");

-- CreateIndex
CREATE INDEX "client_contacts_userId_idx" ON "client_contacts"("userId");

-- AddForeignKey
ALTER TABLE "client_contacts" ADD CONSTRAINT "client_contacts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
