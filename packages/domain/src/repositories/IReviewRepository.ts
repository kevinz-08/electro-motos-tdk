import type { ProductReview } from '@/domain/entities/ProductReview'

export interface CreateReviewInput {
  productId: string
  rating: number
  authorName: string
  email: string
  comment: string
  imageUrl: string | null
  imagePublicId: string | null
}

/**
 * Contrato de acceso a datos de reseñas abiertas (README §35.4).
 * Implementado por PrismaReviewRepository en apps/api.
 */
export interface IReviewRepository {
  /** Slug del producto si existe, está activo y no está en la papelera; null si no se puede reseñar. */
  findReviewableProductSlug(productId: string): Promise<string | null>
  /** true si ese correo ya reseñó ese producto. */
  existsForEmail(productId: string, email: string): Promise<boolean>
  /**
   * Crea la reseña (publicada). Devuelve 'DUPLICATE' si otra petición con el mismo correo
   * ganó la carrera (restricción única de la BD).
   */
  create(input: CreateReviewInput): Promise<ProductReview | 'DUPLICATE'>
  /** Borra la reseña. Devuelve lo necesario para limpiar la imagen y la caché, o null si no existía. */
  delete(id: string): Promise<{ imagePublicId: string | null; productSlug: string } | null>
}

/** Imagen ya validada que se adjunta a una reseña. */
export interface ReviewImageInput {
  data: Uint8Array
  /** Tamaño en bytes (puede diferir de data.length si el caller lo trae del parser). */
  size: number
}

/** Almacenamiento de las fotos de reseñas (Cloudinary en apps/api). */
export interface IReviewImageStorage {
  upload(image: ReviewImageInput, productId: string): Promise<{ url: string; publicId: string }>
  delete(publicId: string): Promise<void>
}
