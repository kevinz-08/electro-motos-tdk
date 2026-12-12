-- Aceites → subcategoría "Mantenimiento" (idempotente).
INSERT INTO "Category" ("id", "name", "slug", "description", "parentId")
SELECT 'cat_' || md5('mantenimiento'), 'Mantenimiento', 'mantenimiento', 'Aceites y productos para el mantenimiento periódico de tu moto.', p."id"
FROM "Category" p WHERE p."slug" = 'aceites'
ON CONFLICT ("slug") DO NOTHING;
