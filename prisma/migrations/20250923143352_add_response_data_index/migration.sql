-- CreateEnum
CREATE TYPE "public"."AggregationType" AS ENUM ('COUNT', 'SUM', 'LATEST', 'RATIO');

-- AlterTable
ALTER TABLE "public"."Field" ADD COLUMN     "isMetric" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "public"."Form" ADD COLUMN     "aggregation" "public"."AggregationType" NOT NULL DEFAULT 'COUNT',
ADD COLUMN     "isCumulative" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX response_data_idx ON "Response" USING gin (data jsonb_path_ops);
