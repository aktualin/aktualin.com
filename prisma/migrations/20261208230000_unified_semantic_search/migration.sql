CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TYPE "ResearchStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "ResearchAccess" AS ENUM ('PUBLIC', 'SUBSCRIBER', 'PAID');
CREATE TYPE "PurchaseStatus" AS ENUM ('ACTIVE', 'REFUNDED', 'EXPIRED');
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'CANCELED', 'EXPIRED');
CREATE TYPE "SearchDocumentType" AS ENUM ('ARTICLE', 'RESEARCH');
CREATE TYPE "SearchIndexStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'OUTDATED');

CREATE TABLE "Research" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "content" TEXT NOT NULL DEFAULT '',
  "contentText" TEXT NOT NULL DEFAULT '',
  "status" "ResearchStatus" NOT NULL DEFAULT 'DRAFT',
  "access" "ResearchAccess" NOT NULL DEFAULT 'PAID',
  "price" INTEGER NOT NULL DEFAULT 0,
  "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "categoryId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "reviewerId" TEXT,
  "coverId" TEXT,
  CONSTRAINT "Research_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Research_slug_key" ON "Research"("slug");
CREATE INDEX "Research_status_publishedAt_idx" ON "Research"("status", "publishedAt");
CREATE INDEX "Research_categoryId_publishedAt_idx" ON "Research"("categoryId", "publishedAt");
CREATE INDEX "Research_authorId_idx" ON "Research"("authorId");

ALTER TABLE "Research"
  ADD CONSTRAINT "Research_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Research_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Research_reviewerId_fkey"
  FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Research_coverId_fkey"
  FOREIGN KEY ("coverId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ResearchPurchase" (
  "id" TEXT NOT NULL,
  "researchId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "PurchaseStatus" NOT NULL DEFAULT 'ACTIVE',
  "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ResearchPurchase_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ResearchPurchase_researchId_userId_key"
  ON "ResearchPurchase"("researchId", "userId");
CREATE INDEX "ResearchPurchase_userId_status_idx"
  ON "ResearchPurchase"("userId", "status");
CREATE INDEX "ResearchPurchase_researchId_status_idx"
  ON "ResearchPurchase"("researchId", "status");

ALTER TABLE "ResearchPurchase"
  ADD CONSTRAINT "ResearchPurchase_researchId_fkey"
  FOREIGN KEY ("researchId") REFERENCES "Research"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ResearchPurchase_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Subscription" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Subscription_userId_status_expiresAt_idx"
  ON "Subscription"("userId", "status", "expiresAt");

ALTER TABLE "Subscription"
  ADD CONSTRAINT "Subscription_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SearchChunk" (
  "id" TEXT NOT NULL,
  "documentType" "SearchDocumentType" NOT NULL,
  "documentId" TEXT NOT NULL,
  "articleId" TEXT,
  "researchId" TEXT,
  "chunkIndex" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "contentHash" TEXT NOT NULL,
  "section" TEXT,
  "categoryName" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3),
  "url" TEXT NOT NULL,
  "accessLevel" "ResearchAccess" NOT NULL DEFAULT 'PUBLIC',
  "isPublished" BOOLEAN NOT NULL DEFAULT false,
  "embeddingModel" TEXT NOT NULL DEFAULT 'Supabase/gte-small',
  "embeddingStatus" "SearchIndexStatus" NOT NULL DEFAULT 'PENDING',
  "embedding" extensions.vector(384),
  "searchVector" tsvector
    GENERATED ALWAYS AS (
      to_tsvector(
        'simple',
        coalesce("title", '') || ' ' ||
        coalesce("summary", '') || ' ' ||
        coalesce("section", '') || ' ' ||
        coalesce("content", '')
      )
    ) STORED,
  "embeddingError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SearchChunk_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SearchChunk_documentType_documentId_chunkIndex_key"
  ON "SearchChunk"("documentType", "documentId", "chunkIndex");
CREATE INDEX "SearchChunk_documentType_documentId_idx"
  ON "SearchChunk"("documentType", "documentId");
CREATE INDEX "SearchChunk_isPublished_publishedAt_idx"
  ON "SearchChunk"("isPublished", "publishedAt");
CREATE INDEX "SearchChunk_embeddingStatus_idx"
  ON "SearchChunk"("embeddingStatus");
CREATE INDEX "SearchChunk_searchVector_idx"
  ON "SearchChunk" USING GIN ("searchVector");
CREATE INDEX "SearchChunk_embedding_hnsw_idx"
  ON "SearchChunk" USING hnsw ("embedding" extensions.vector_cosine_ops)
  WHERE "embedding" IS NOT NULL;

ALTER TABLE "SearchChunk"
  ADD CONSTRAINT "SearchChunk_articleId_fkey"
  FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "SearchChunk_researchId_fkey"
  FOREIGN KEY ("researchId") REFERENCES "Research"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SearchIndexJob" (
  "id" TEXT NOT NULL,
  "documentType" "SearchDocumentType" NOT NULL,
  "documentId" TEXT NOT NULL,
  "contentHash" TEXT NOT NULL,
  "status" "SearchIndexStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SearchIndexJob_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SearchIndexJob_documentType_documentId_key"
  ON "SearchIndexJob"("documentType", "documentId");
CREATE INDEX "SearchIndexJob_status_nextAttemptAt_idx"
  ON "SearchIndexJob"("status", "nextAttemptAt");

ALTER TABLE "Research" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ResearchPurchase" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SearchChunk" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SearchIndexJob" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "research_public_read"
ON "Research"
FOR SELECT
TO anon, authenticated
USING (
  "status" = 'PUBLISHED'
  AND "publishedAt" IS NOT NULL
  AND "publishedAt" <= CURRENT_TIMESTAMP
  AND "access" = 'PUBLIC'
);

CREATE POLICY "research_subscriber_read"
ON "Research"
FOR SELECT
TO authenticated
USING (
  "status" = 'PUBLISHED'
  AND "publishedAt" IS NOT NULL
  AND "publishedAt" <= CURRENT_TIMESTAMP
  AND "access" = 'SUBSCRIBER'
  AND EXISTS (
    SELECT 1 FROM "Subscription" s
    WHERE s."userId" = (SELECT auth.uid()::text)
      AND s."status" = 'ACTIVE'
      AND s."expiresAt" > CURRENT_TIMESTAMP
  )
);

CREATE POLICY "research_purchase_read"
ON "Research"
FOR SELECT
TO authenticated
USING (
  "status" = 'PUBLISHED'
  AND "publishedAt" IS NOT NULL
  AND "publishedAt" <= CURRENT_TIMESTAMP
  AND "access" = 'PAID'
  AND EXISTS (
    SELECT 1 FROM "ResearchPurchase" p
    WHERE p."researchId" = "Research"."id"
      AND p."userId" = (SELECT auth.uid()::text)
      AND p."status" = 'ACTIVE'
      AND (p."expiresAt" IS NULL OR p."expiresAt" > CURRENT_TIMESTAMP)
  )
);

CREATE POLICY "research_purchase_owner_read"
ON "ResearchPurchase"
FOR SELECT
TO authenticated
USING ("userId" = (SELECT auth.uid()::text));

CREATE POLICY "subscription_owner_read"
ON "Subscription"
FOR SELECT
TO authenticated
USING ("userId" = (SELECT auth.uid()::text));

CREATE POLICY "search_chunk_public_read"
ON "SearchChunk"
FOR SELECT
TO anon, authenticated
USING (
  "isPublished" = true
  AND "publishedAt" IS NOT NULL
  AND "publishedAt" <= CURRENT_TIMESTAMP
  AND "accessLevel" = 'PUBLIC'
);

CREATE POLICY "search_chunk_subscriber_read"
ON "SearchChunk"
FOR SELECT
TO authenticated
USING (
  "isPublished" = true
  AND "publishedAt" IS NOT NULL
  AND "publishedAt" <= CURRENT_TIMESTAMP
  AND "accessLevel" = 'SUBSCRIBER'
  AND EXISTS (
    SELECT 1 FROM "Subscription" s
    WHERE s."userId" = (SELECT auth.uid()::text)
      AND s."status" = 'ACTIVE'
      AND s."expiresAt" > CURRENT_TIMESTAMP
  )
);

CREATE POLICY "search_chunk_purchase_read"
ON "SearchChunk"
FOR SELECT
TO authenticated
USING (
  "isPublished" = true
  AND "publishedAt" IS NOT NULL
  AND "publishedAt" <= CURRENT_TIMESTAMP
  AND "accessLevel" = 'PAID'
  AND "researchId" IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM "ResearchPurchase" p
    WHERE p."researchId" = "SearchChunk"."researchId"
      AND p."userId" = (SELECT auth.uid()::text)
      AND p."status" = 'ACTIVE'
      AND (p."expiresAt" IS NULL OR p."expiresAt" > CURRENT_TIMESTAMP)
  )
);
