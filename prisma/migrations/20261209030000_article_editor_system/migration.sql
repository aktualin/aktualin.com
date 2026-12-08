ALTER TYPE "ArticleStatus" ADD VALUE IF NOT EXISTS 'SCHEDULED';

ALTER TABLE "Article"
  ADD COLUMN "contentJson" JSONB,
  ADD COLUMN "contentHtml" TEXT,
  ADD COLUMN "scheduledAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "Article_status_scheduledAt_idx"
  ON "Article"("status", "scheduledAt");
CREATE INDEX "Article_deletedAt_publishedAt_idx"
  ON "Article"("deletedAt", "publishedAt");

CREATE TABLE "ArticleRevision" (
  "id" TEXT NOT NULL,
  "articleId" TEXT NOT NULL,
  "revisionNumber" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "kicker" TEXT,
  "summary" TEXT NOT NULL,
  "content" TEXT NOT NULL DEFAULT '',
  "contentJson" JSONB,
  "contentHtml" TEXT,
  "contentText" TEXT NOT NULL DEFAULT '',
  "status" "ArticleStatus" NOT NULL,
  "scheduledAt" TIMESTAMP(3),
  "publishedAt" TIMESTAMP(3),
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "savedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArticleRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ArticleRevision_articleId_revisionNumber_key"
  ON "ArticleRevision"("articleId", "revisionNumber");
CREATE INDEX "ArticleRevision_articleId_createdAt_idx"
  ON "ArticleRevision"("articleId", "createdAt");

ALTER TABLE "ArticleRevision"
  ADD CONSTRAINT "ArticleRevision_articleId_fkey"
  FOREIGN KEY ("articleId") REFERENCES "Article"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ArticlePublishLog" (
  "id" TEXT NOT NULL,
  "articleId" TEXT NOT NULL,
  "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "outcome" TEXT NOT NULL,
  "errorCode" TEXT,
  "errorMessage" TEXT,
  "cronRunId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArticlePublishLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ArticlePublishLog_articleId_attemptedAt_idx"
  ON "ArticlePublishLog"("articleId", "attemptedAt");
CREATE INDEX "ArticlePublishLog_outcome_attemptedAt_idx"
  ON "ArticlePublishLog"("outcome", "attemptedAt");

ALTER TABLE "ArticlePublishLog"
  ADD CONSTRAINT "ArticlePublishLog_articleId_fkey"
  FOREIGN KEY ("articleId") REFERENCES "Article"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
