import type { IReviewImageStorage, IReviewRepository } from '@/domain/repositories/IReviewRepository'
import { Result, ok, err, AppError } from '@/domain/shared/Result'

/**
 * Use case: el admin borra una reseña publicada (README §35.4). Borra también su foto;
 * si el almacenamiento falla, la reseña ya está borrada y la foto queda huérfana (no bloquea).
 * Devuelve el slug del producto para invalidar su caché.
 */
export class DeleteProductReview {
  constructor(
    private readonly reviewRepo: IReviewRepository,
    private readonly imageStorage: IReviewImageStorage,
  ) {}

  async execute(id: string): Promise<Result<{ productSlug: string }>> {
    try {
      const deleted = await this.reviewRepo.delete(id)
      if (!deleted) return err(new AppError('NOT_FOUND', 'Reseña no encontrada'))
      if (deleted.imagePublicId) await this.imageStorage.delete(deleted.imagePublicId).catch(() => undefined)
      return ok({ productSlug: deleted.productSlug })
    } catch (e) {
      return err(new AppError('INTERNAL_ERROR', 'No se pudo borrar la reseña', e))
    }
  }
}
