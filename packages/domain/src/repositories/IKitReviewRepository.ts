import type { ProductReview } from '@/domain/entities/ProductReview'

/** Reseña abierta de un kit o combo: misma forma que la de un producto, ligada al kit. */
export type KitReview = Omit<ProductReview, 'productId'> & { kitId: string }

export interface CreateKitReviewInput {
  kitId: string
  rating: number
  authorName: string
  email: string
  comment: string
  imageUrl: string | null
  imagePublicId: string | null
}

/**
 * Contrato de acceso a datos de reseñas de kits/combos. Implementado por
 * PrismaKitReviewRepository en apps/api. La subida de fotos reutiliza IReviewImageStorage.
 */
export interface IKitReviewRepository {
  /** Slug del kit/combo si existe, está activo y no está borrado; null si no se puede reseñar. */
  findReviewableKitSlug(kitId: string): Promise<string | null>
  /** true si ese correo ya reseñó ese kit. */
  existsForEmail(kitId: string, email: string): Promise<boolean>
  /** Crea la reseña (publicada). 'DUPLICATE' si otra petición con el mismo correo ganó la carrera. */
  create(input: CreateKitReviewInput): Promise<KitReview | 'DUPLICATE'>
  /** Borra la reseña. Devuelve lo necesario para limpiar la imagen y la caché, o null si no existía. */
  delete(id: string): Promise<{ imagePublicId: string | null; kitSlug: string } | null>
}
