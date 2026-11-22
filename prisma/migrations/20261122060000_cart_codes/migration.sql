ALTER TABLE "Cart" ADD COLUMN "discountCodes" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Cart" DROP COLUMN "discountCode";
DROP INDEX IF EXISTS "CartItem_cartId_productId_variantId_key";
