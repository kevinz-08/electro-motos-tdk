-- "Conectores": de Repuestos a Sistema Eléctrico. Los productos conservan su categoryId.
UPDATE "Category"
SET "parentId" = (SELECT "id" FROM "Category" WHERE "slug" = 'sistema-electrico')
WHERE "slug" = 'conectores';
