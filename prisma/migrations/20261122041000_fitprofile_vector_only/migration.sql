-- Fit Passport privacy invariant: raw body measurements are never persisted.
-- Only the normalized vector is stored.
ALTER TABLE "FitProfile" DROP COLUMN "heightCm";
ALTER TABLE "FitProfile" DROP COLUMN "chestCm";
ALTER TABLE "FitProfile" DROP COLUMN "waistCm";
ALTER TABLE "FitProfile" DROP COLUMN "hipCm";
ALTER TABLE "FitProfile" DROP COLUMN "inseamCm";
ALTER TABLE "FitProfile" DROP COLUMN "shoulderCm";
