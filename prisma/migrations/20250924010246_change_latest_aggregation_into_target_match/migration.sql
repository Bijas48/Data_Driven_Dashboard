/*
  Warnings:

  - The values [LATEST] on the enum `AggregationType` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "public"."AggregationType_new" AS ENUM ('COUNT', 'SUM', 'TARGET_MATCH', 'RATIO');
ALTER TABLE "public"."Form" ALTER COLUMN "aggregation" DROP DEFAULT;
ALTER TABLE "public"."Form" ALTER COLUMN "aggregation" TYPE "public"."AggregationType_new" USING ("aggregation"::text::"public"."AggregationType_new");
ALTER TYPE "public"."AggregationType" RENAME TO "AggregationType_old";
ALTER TYPE "public"."AggregationType_new" RENAME TO "AggregationType";
DROP TYPE "public"."AggregationType_old";
ALTER TABLE "public"."Form" ALTER COLUMN "aggregation" SET DEFAULT 'COUNT';
COMMIT;

-- DropIndex
DROP INDEX "public"."response_data_idx";
