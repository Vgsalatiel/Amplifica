-- Perfil privado: a pessoa escolhe quem a segue.
ALTER TABLE "User" ADD COLUMN "isPrivate" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "FollowStatus" AS ENUM ('ACCEPTED', 'PENDING');

-- Quem já seguia continua seguindo: as linhas existentes ficam ACCEPTED.
ALTER TABLE "Follow" ADD COLUMN "status" "FollowStatus" NOT NULL DEFAULT 'ACCEPTED';

DROP INDEX "Follow_followedId_createdAt_idx";
CREATE INDEX "Follow_followedId_status_createdAt_idx" ON "Follow"("followedId", "status", "createdAt");
