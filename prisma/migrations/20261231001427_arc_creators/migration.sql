-- CreateTable
CREATE TABLE "StoryArcCreator" (
    "storyArcId" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StoryArcCreator_pkey" PRIMARY KEY ("storyArcId","creatorId","role")
);

-- CreateIndex
CREATE INDEX "StoryArcCreator_creatorId_idx" ON "StoryArcCreator"("creatorId");

-- AddForeignKey
ALTER TABLE "StoryArcCreator" ADD CONSTRAINT "StoryArcCreator_storyArcId_fkey" FOREIGN KEY ("storyArcId") REFERENCES "StoryArc"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryArcCreator" ADD CONSTRAINT "StoryArcCreator_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Creator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
