-- Reseñas abiertas (README §35.4) — PASO 2 de 2: LIMPIEZA.
--
-- APLICAR SOLO DESPUÉS de desplegar el código nuevo (API y web). Rompe el código anterior.
-- Pasos: mover esta carpeta a prisma/migrations/ y correr `prisma migrate deploy`.

-- Reseñas verificadas viejas (sin correo) y cualquier fila que el código viejo haya creado antes del despliegue.
DELETE FROM "ProductReview" WHERE "email" IS NULL;

ALTER TABLE "ProductReview" DROP CONSTRAINT IF EXISTS "ProductReview_orderItemId_fkey";
ALTER TABLE "ProductReview" DROP CONSTRAINT IF EXISTS "ProductReview_installedModelId_fkey";
DROP INDEX IF EXISTS "ProductReview_orderItemId_key";
DROP INDEX IF EXISTS "ProductReview_productId_status_createdAt_idx";
DROP INDEX IF EXISTS "ProductReview_status_createdAt_idx";
DROP INDEX IF EXISTS "ProductReview_installedModelId_idx";

ALTER TABLE "ProductReview"
  DROP COLUMN IF EXISTS "orderItemId",
  DROP COLUMN IF EXISTS "recommends",
  DROP COLUMN IF EXISTS "status",
  DROP COLUMN IF EXISTS "moderatedAt",
  DROP COLUMN IF EXISTS "installedModelId",
  DROP COLUMN IF EXISTS "installedCity";

ALTER TABLE "ProductReview" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "ProductReview" ALTER COLUMN "comment" SET NOT NULL;

-- Ya no se piden reseñas por correo.
ALTER TABLE "Order" DROP COLUMN IF EXISTS "reviewRequestedAt";
DELETE FROM "EmailQueue" WHERE "kind" = 'REVIEW_REQUEST';
