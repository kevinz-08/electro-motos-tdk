# Migraciones pendientes

Migraciones que **no** deben aplicarse todavía. `prisma migrate deploy` solo lee `prisma/migrations/`,
así que las que viven aquí no se aplican por accidente.

| Carpeta | Cuándo | Cómo |
|---|---|---|
| `20261204300000_open_reviews_contract` | **Después** de desplegar el API y la web con las reseñas abiertas (README §35.4) | Mover la carpeta a `prisma/migrations/` y correr `pnpm --filter @h2r/database exec prisma migrate deploy` |

Antes de ese paso, el código nuevo ignora las reseñas viejas (sin correo) y no procesa correos `REVIEW_REQUEST`.
