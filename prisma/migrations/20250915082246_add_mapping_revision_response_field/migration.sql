/*
  Warnings:

  - You are about to drop the column `revisionOfId` on the `Response` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."Response" DROP CONSTRAINT "Response_revisionOfId_fkey";

-- AlterTable
ALTER TABLE "public"."Response" DROP COLUMN "revisionOfId",
ADD COLUMN     "revision_of_id" INTEGER;

-- AddForeignKey
ALTER TABLE "public"."Response" ADD CONSTRAINT "Response_revision_of_id_fkey" FOREIGN KEY ("revision_of_id") REFERENCES "public"."Response"("id") ON DELETE SET NULL ON UPDATE CASCADE;
