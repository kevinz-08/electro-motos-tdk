-- Reseñas abiertas (README §35.4) — PASO 1 de 2: EXPANSIÓN.
--
-- Compatible con el código publicado ANTES del cambio (reseñas verificadas): solo agrega
-- columnas e índices y relaja restricciones; no borra nada. Se puede aplicar antes del despliegue.
-- El PASO 2 (borrar lo viejo) está en prisma/pending-migrations/ y se aplica DESPUÉS de desplegar.

-- Columnas nuevas (nulas hasta el paso 2, que las hace obligatorias).
ALTER TABLE "ProductReview" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "ProductReview" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
ALTER TABLE "ProductReview" ADD COLUMN IF NOT EXISTS "imagePublicId" TEXT;

-- El código nuevo inserta reseñas sin pedido ni "¿lo recomiendas?".
ALTER TABLE "ProductReview" ALTER COLUMN "orderItemId" DROP NOT NULL;
ALTER TABLE "ProductReview" ALTER COLUMN "recommends" SET DEFAULT true;

-- Una reseña por correo y producto (los NULL de las filas viejas no chocan entre sí).
CREATE UNIQUE INDEX IF NOT EXISTS "ProductReview_productId_email_key" ON "ProductReview"("productId", "email");
CREATE INDEX IF NOT EXISTS "ProductReview_productId_createdAt_idx" ON "ProductReview"("productId", "createdAt");
CREATE INDEX IF NOT EXISTS "ProductReview_createdAt_idx" ON "ProductReview"("createdAt");
