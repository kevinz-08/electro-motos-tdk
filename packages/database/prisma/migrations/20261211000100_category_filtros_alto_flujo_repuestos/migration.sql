-- "Filtros de aire de alto flujo": de Accesorios a Repuestos y renombrada. Los productos conservan su categoryId.
UPDATE "Category"
SET "parentId" = (SELECT "id" FROM "Category" WHERE "slug" = 'repuestos'),
    "name" = 'Filtros de aire de alto flujo'
WHERE "slug" = 'filtros-de-aire';
