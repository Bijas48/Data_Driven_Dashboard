-- CreateEnum
CREATE TYPE "public"."TargetType" AS ENUM ('NUMERIC', 'QUALITATIVE');

-- AlterTable
ALTER TABLE "public"."Target" ADD COLUMN     "type" "public"."TargetType" NOT NULL DEFAULT 'NUMERIC';
