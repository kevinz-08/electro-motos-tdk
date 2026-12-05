/**
 * Reseña abierta de producto (README §35.4).
 *
 * Cualquier persona puede dejarla desde la ficha y se publica al instante; el admin
 * borra las que no sirvan. Una por correo y producto. El correo es privado: la tienda
 * nunca lo muestra.
 */
export interface ProductReview {
  id: string
  productId: string
  /** 1 a 5 estrellas. */
  rating: number
  /** Nombre público ya formateado ("Carlos P."). */
  authorName: string
  /** Correo en minúsculas. Solo para el admin. */
  email: string
  comment: string
  imageUrl: string | null
  imagePublicId: string | null
  createdAt: Date
}

/**
 * Filtro Prisma de reseñas abiertas válidas. Entre el paso 1 (expansión) y el paso 2 (limpieza)
 * de la migración de reseñas (README §35.4) la tabla todavía tiene reseñas verificadas viejas, sin
 * correo: `email <> ''` las excluye (en SQL, NULL no cumple la comparación). Tras el paso 2 no
 * filtra nada, pero se puede dejar.
 */
export const OPEN_REVIEW_WHERE = { email: { not: '' } } as const

export const REVIEW_COMMENT_MIN_LENGTH = 10
export const REVIEW_COMMENT_MAX_LENGTH = 500
export const REVIEW_AUTHOR_MIN_LENGTH = 2
export const REVIEW_AUTHOR_MAX_LENGTH = 60
export const REVIEW_EMAIL_MAX_LENGTH = 254
/** Tamaño máximo de la foto de una reseña (bytes). */
export const REVIEW_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const REVIEW_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type ReviewImageMimeType = (typeof REVIEW_IMAGE_MIME_TYPES)[number]

export interface RatingSummary {
  /** Promedio 1–5 redondeado a 1 decimal. */
  average: number
  /** Cantidad de reseñas consideradas. */
  count: number
  /** Porcentaje entero (0–100) de reseñas con 4 o 5 estrellas. */
  recommendPercent: number
  /** Cantidad de reseñas por estrella: distribution[5] = reseñas de 5 estrellas. */
  distribution: Record<1 | 2 | 3 | 4 | 5, number>
}

/** Resume un conjunto de reseñas publicadas. null si no hay ninguna. */
export function summarizeReviews(reviews: ReadonlyArray<Pick<ProductReview, 'rating'>>): RatingSummary | null {
  if (reviews.length === 0) return null
  const distribution: RatingSummary['distribution'] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  let total = 0
  for (const r of reviews) {
    total += r.rating
    const star = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5
    distribution[star]++
  }
  return {
    average: Math.round((total / reviews.length) * 10) / 10,
    count: reviews.length,
    recommendPercent: Math.round(((distribution[4] + distribution[5]) / reviews.length) * 100),
    distribution,
  }
}

/**
 * Formatea el nombre público: primer nombre + inicial del apellido ("Carlos Pérez" → "Carlos P.").
 * Evita publicar el nombre completo de quien reseña (Ley 1581 de protección de datos).
 */
export function publicAuthorName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'Cliente'
  const first = parts[0]!
  const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1]!.charAt(0).toUpperCase()}.` : ''
  return `${first.charAt(0).toUpperCase()}${first.slice(1)}${lastInitial}`.slice(0, REVIEW_AUTHOR_MAX_LENGTH)
}

/** Validación sencilla de correo (la misma regla que el checkout de invitados). */
export function isValidReviewEmail(email: string): boolean {
  return email.length <= REVIEW_EMAIL_MAX_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/**
 * Tipo REAL de una imagen a partir de sus primeros bytes (no confía en el Content-Type
 * que manda el navegador). null si no es JPEG, PNG ni WEBP.
 */
export function detectReviewImageType(bytes: Uint8Array): ReviewImageMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (
    bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png'
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 // RIFF
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 // WEBP
  ) return 'image/webp'
  return null
}
