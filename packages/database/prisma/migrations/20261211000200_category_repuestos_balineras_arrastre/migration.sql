-- Repuestos → "Balineras" y "Kit de arrastre" (idempotente).
INSERT INTO "Category" ("id", "name", "slug", "description", "parentId")
SELECT 'cat_' || md5('balineras'), 'Balineras', 'balineras', 'Balineras y rodamientos para ruedas, dirección y motor.', p."id"
FROM "Category" p WHERE p."slug" = 'repuestos'
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "Category" ("id", "name", "slug", "description", "parentId")
SELECT 'cat_' || md5('kit-de-arrastre'), 'Kit de arrastre', 'kit-de-arrastre', 'Kits de arrastre: piñón, catalina y cadena.', p."id"
FROM "Category" p WHERE p."slug" = 'repuestos'
ON CONFLICT ("slug") DO NOTHING;
