-- Accesorios → "CarPlay" (idempotente). "Balaclavas" NO se borra: sigue en la base de datos con sus productos; solo sale del menú.
INSERT INTO "Category" ("id", "name", "slug", "description", "parentId")
SELECT 'cat_' || md5('carplay'), 'CarPlay', 'carplay', 'Pantallas y dispositivos CarPlay para moto.', p."id"
FROM "Category" p WHERE p."slug" = 'accesorios'
ON CONFLICT ("slug") DO NOTHING;
