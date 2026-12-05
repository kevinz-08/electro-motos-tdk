-- Combos (README §35.3): un Kit puede presentarse como KIT o COMBO. Aditiva: los kits existentes quedan como KIT.
CREATE TYPE "KitKind" AS ENUM ('KIT', 'COMBO');

ALTER TABLE "Kit" ADD COLUMN "kind" "KitKind" NOT NULL DEFAULT 'KIT';

DROP INDEX IF EXISTS "Kit_isActive_deletedAt_idx";
CREATE INDEX "Kit_kind_isActive_deletedAt_idx" ON "Kit"("kind", "isActive", "deletedAt");

-- Descuento de kits/combos aplicado en el pedido (ya restado de "total") y su detalle.
ALTER TABLE "Order" ADD COLUMN "bundleDiscountAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "bundles" JSONB;

ALTER TABLE "Order" ADD CONSTRAINT "Order_bundleDiscountAmount_check" CHECK ("bundleDiscountAmount" >= 0);
