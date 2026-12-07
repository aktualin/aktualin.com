-- Sign in with Vercel replaces the local password column. Identity is the OIDC
-- `sub` claim; email stays the invite/link key. CUSTOMER is a reader account.

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'CUSTOMER';

-- AlterTable
ALTER TABLE "User" DROP COLUMN "passwordHash",
ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "vercelUserId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_vercelUserId_key" ON "User"("vercelUserId");
