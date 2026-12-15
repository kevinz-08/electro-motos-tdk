-- Reseñas abiertas de kits y combos (misma mecánica que ProductReview).
CREATE TABLE "KitReview" (
    "id" TEXT NOT NULL,
    "kitId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "authorName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "comment" TEXT NOT NULL,
    "imageUrl" TEXT,
    "imagePublicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KitReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "KitReview_rating_range" CHECK ("rating" BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX "KitReview_kitId_email_key" ON "KitReview"("kitId", "email");
CREATE INDEX "KitReview_kitId_createdAt_idx" ON "KitReview"("kitId", "createdAt");
CREATE INDEX "KitReview_createdAt_idx" ON "KitReview"("createdAt");

ALTER TABLE "KitReview" ADD CONSTRAINT "KitReview_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "Kit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
