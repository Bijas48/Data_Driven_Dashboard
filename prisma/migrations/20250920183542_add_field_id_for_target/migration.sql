-- AlterTable
ALTER TABLE "public"."Target" ADD COLUMN     "fieldId" INTEGER;

-- AddForeignKey
ALTER TABLE "public"."Target" ADD CONSTRAINT "Target_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "public"."Field"("id") ON DELETE SET NULL ON UPDATE CASCADE;
