/*
  Warnings:

  - Added the required column `periodId` to the `Response` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "public"."Triwulan" AS ENUM ('Q1', 'Q2', 'Q3', 'Q4');

-- AlterTable
ALTER TABLE "public"."Response" ADD COLUMN     "periodId" INTEGER NOT NULL;

-- CreateTable
CREATE TABLE "public"."Period" (
    "id" SERIAL NOT NULL,
    "year" INTEGER NOT NULL,
    "triwulan" "public"."Triwulan" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Period_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "public"."Response" ADD CONSTRAINT "Response_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "public"."Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
