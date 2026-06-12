-- CreateEnum
CREATE TYPE "AudioKind" AS ENUM ('VOICEOVER', 'DIALOGUE', 'MUSIC', 'SFX', 'AMBIENT');

-- CreateEnum
CREATE TYPE "NleExportFormat" AS ENUM ('FCPXML', 'CAPCUT_JSON', 'EDL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AICapability" ADD VALUE 'MUSIC';
ALTER TYPE "AICapability" ADD VALUE 'SFX';
ALTER TYPE "AICapability" ADD VALUE 'VOICE_CLONE';

-- AlterEnum
ALTER TYPE "AIJobKind" ADD VALUE 'AUDIO_GENERATE';

-- AlterTable
ALTER TABLE "Character" ADD COLUMN     "visualIdentity" JSONB,
ADD COLUMN     "voiceId" TEXT,
ADD COLUMN     "voiceModelKey" TEXT,
ADD COLUMN     "voiceProvider" TEXT;

-- AlterTable
ALTER TABLE "Storyboard" ADD COLUMN     "costUsd" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "VideoClip" ADD COLUMN     "costUsd" DOUBLE PRECISION,
ADD COLUMN     "isSelected" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "variantIndex" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AudioClip" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sceneId" TEXT,
    "shotId" TEXT,
    "characterId" TEXT,
    "kind" "AudioKind" NOT NULL DEFAULT 'VOICEOVER',
    "text" TEXT,
    "prompt" TEXT,
    "audioUrl" TEXT,
    "durationSec" DOUBLE PRECISION,
    "isSelected" BOOLEAN NOT NULL DEFAULT false,
    "variantIndex" INTEGER NOT NULL DEFAULT 0,
    "providerId" TEXT NOT NULL,
    "modelKey" TEXT NOT NULL,
    "voiceId" TEXT,
    "status" "GenerationStatus" NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "costUsd" DOUBLE PRECISION,
    "jobId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AudioClip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NleExport" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "format" "NleExportFormat" NOT NULL,
    "fileUrl" TEXT,
    "fileSize" INTEGER,
    "clipCount" INTEGER,
    "audioCount" INTEGER,
    "totalDurSec" DOUBLE PRECISION,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NleExport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AudioClip_jobId_key" ON "AudioClip"("jobId");

-- CreateIndex
CREATE INDEX "AudioClip_projectId_kind_idx" ON "AudioClip"("projectId", "kind");

-- CreateIndex
CREATE INDEX "AudioClip_shotId_idx" ON "AudioClip"("shotId");

-- CreateIndex
CREATE INDEX "AudioClip_characterId_idx" ON "AudioClip"("characterId");

-- CreateIndex
CREATE INDEX "NleExport_projectId_idx" ON "NleExport"("projectId");

-- AddForeignKey
ALTER TABLE "AudioClip" ADD CONSTRAINT "AudioClip_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioClip" ADD CONSTRAINT "AudioClip_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioClip" ADD CONSTRAINT "AudioClip_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "AIProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioClip" ADD CONSTRAINT "AudioClip_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AIJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NleExport" ADD CONSTRAINT "NleExport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
