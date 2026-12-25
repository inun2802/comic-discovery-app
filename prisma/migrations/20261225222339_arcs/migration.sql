-- AlterTable
ALTER TABLE "StoryArc" ADD COLUMN     "order" INTEGER,
ADD COLUMN     "tier" TEXT,
ADD COLUMN     "why" TEXT;

-- CreateTable
CREATE TABLE "StoryArcCharacter" (
    "storyArcId" TEXT NOT NULL,
    "characterId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StoryArcCharacter_pkey" PRIMARY KEY ("storyArcId","characterId")
);

-- CreateTable
CREATE TABLE "StoryArcTeam" (
    "storyArcId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,

    CONSTRAINT "StoryArcTeam_pkey" PRIMARY KEY ("storyArcId","teamId")
);

-- CreateTable
CREATE TABLE "FirstAppearance" (
    "characterId" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,

    CONSTRAINT "FirstAppearance_pkey" PRIMARY KEY ("characterId")
);

-- CreateIndex
CREATE INDEX "StoryArcCharacter_characterId_role_idx" ON "StoryArcCharacter"("characterId", "role");

-- CreateIndex
CREATE INDEX "FirstAppearance_issueId_idx" ON "FirstAppearance"("issueId");

-- AddForeignKey
ALTER TABLE "StoryArcCharacter" ADD CONSTRAINT "StoryArcCharacter_storyArcId_fkey" FOREIGN KEY ("storyArcId") REFERENCES "StoryArc"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryArcCharacter" ADD CONSTRAINT "StoryArcCharacter_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryArcTeam" ADD CONSTRAINT "StoryArcTeam_storyArcId_fkey" FOREIGN KEY ("storyArcId") REFERENCES "StoryArc"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryArcTeam" ADD CONSTRAINT "StoryArcTeam_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FirstAppearance" ADD CONSTRAINT "FirstAppearance_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FirstAppearance" ADD CONSTRAINT "FirstAppearance_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "Issue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
