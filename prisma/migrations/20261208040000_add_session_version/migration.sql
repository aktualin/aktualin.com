-- Admin sessions carry the version in the JWT, so a password change or
-- forced logout invalidates tokens without a session table.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;

