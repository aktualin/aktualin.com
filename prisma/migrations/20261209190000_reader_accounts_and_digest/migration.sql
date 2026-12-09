-- AlterTable
ALTER TABLE "User" ADD COLUMN "notifyNewArticles" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "notifyToken" TEXT,
ADD COLUMN "lastArticleDigestAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ReaderDigestRun" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "articleCount" INTEGER NOT NULL DEFAULT 0,
    "recipientCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ReaderDigestRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_notifyToken_key" ON "User"("notifyToken");

-- CreateIndex
CREATE INDEX "ReaderDigestRun_startedAt_idx" ON "ReaderDigestRun"("startedAt");
