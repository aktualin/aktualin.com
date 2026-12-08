CREATE TYPE "ArticleFormat" AS ENUM (
  'STANDARD',
  'PHOTO',
  'VIDEO',
  'INFOGRAPHIC',
  'COLUMN'
);

ALTER TABLE "Article"
ADD COLUMN "format" "ArticleFormat" NOT NULL DEFAULT 'STANDARD';

CREATE INDEX "Article_format_status_publishedAt_idx"
ON "Article"("format", "status", "publishedAt");
