ALTER TABLE "SearchChunk"
ADD COLUMN "articleFormat" "ArticleFormat" NOT NULL DEFAULT 'STANDARD';

CREATE INDEX "SearchChunk_articleFormat_isPublished_idx"
ON "SearchChunk"("isPublished", "articleFormat");
