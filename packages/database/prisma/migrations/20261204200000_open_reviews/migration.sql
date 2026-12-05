-- Reseñas abiertas (README §35.4). Reemplaza las reseñas verificadas (§22.6), que no se usaban:
-- se borran las reseñas existentes y se recrea la tabla con el modelo nuevo.

DROP TABLE IF EXISTS "ProductReview";

CREATE TABLE "ProductReview" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "authorName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "comment" TEXT NOT NULL,
    "imageUrl" TEXT,
    "imagePublicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductReview_rating_range" CHECK ("rating" BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX "ProductReview_productId_email_key" ON "ProductReview"("productId", "email");
CREATE INDEX "ProductReview_productId_createdAt_idx" ON "ProductReview"("productId", "createdAt");
CREATE INDEX "ProductReview_createdAt_idx" ON "ProductReview"("createdAt");

ALTER TABLE "ProductReview" ADD CONSTRAINT "ProductReview_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ya no se piden reseñas por correo.
ALTER TABLE "Order" DROP COLUMN IF EXISTS "reviewRequestedAt";
DELETE FROM "EmailQueue" WHERE "kind" = 'REVIEW_REQUEST';
