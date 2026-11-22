DROP INDEX IF EXISTS "Cart_sessionId_key";
DROP INDEX IF EXISTS "Cart_sessionId_idx";
ALTER TABLE "Cart" DROP COLUMN "sessionId";
