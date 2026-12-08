-- Identity moves to Supabase Auth (`auth.users`). This table becomes pure
-- metadata keyed by that auth user's UUID; the credential, email confirmation
-- and sessions are owned by Supabase Auth.
--
-- `User.id` now holds the auth UUID. A one-off script
-- (scripts/migrate-users-to-supabase-auth.ts) creates the auth users and
-- rewrites the ids; the Article/MediaAsset foreign keys are ON UPDATE CASCADE,
-- so that rewrite carries through automatically.

-- DropIndex
DROP INDEX "User_vercelUserId_key";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "sessionVersion",
DROP COLUMN "vercelUserId";

-- DropTable
DROP TABLE "RefreshToken";
