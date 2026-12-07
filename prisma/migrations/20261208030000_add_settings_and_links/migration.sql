-- Reader-visible copy and link sets move out of components and into the DB.
-- src/lib/settings.ts holds matching defaults as the disaster floor.

-- CreateEnum
CREATE TYPE "LinkPlacement" AS ENUM ('FOOTER', 'SOCIAL', 'UTILITY', 'SHARE');

-- CreateTable
CREATE TABLE "ContentString" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "group" TEXT NOT NULL DEFAULT 'general',
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentString_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "LinkGroup" (
    "id" TEXT NOT NULL,
    "placement" "LinkPlacement" NOT NULL,
    "heading" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LinkGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LinkItem" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "icon" TEXT,
    "isExternal" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LinkItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContentString_group_idx" ON "ContentString"("group");

-- CreateIndex
CREATE INDEX "LinkGroup_placement_order_idx" ON "LinkGroup"("placement", "order");

-- CreateIndex
CREATE INDEX "LinkItem_groupId_order_idx" ON "LinkItem"("groupId", "order");

-- AddForeignKey
ALTER TABLE "LinkItem" ADD CONSTRAINT "LinkItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "LinkGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

