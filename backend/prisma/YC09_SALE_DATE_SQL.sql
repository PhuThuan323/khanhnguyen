-- GARAGE OS - freeze the cost cutoff used when a sale date is corrected.
-- BACK UP DATABASE FIRST. This file only adds a nullable column and backfills sold deals.
BEGIN;
ALTER TABLE "CarDeal" ADD COLUMN IF NOT EXISTS "costCutoffAt" TIMESTAMP(3);
UPDATE "CarDeal" SET "costCutoffAt" = "soldAt" WHERE "soldAt" IS NOT NULL AND "costCutoffAt" IS NULL;
COMMIT;
