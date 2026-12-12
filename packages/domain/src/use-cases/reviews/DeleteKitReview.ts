import type { IReviewImageStorage } from '@/domain/repositories/IReviewRepository'
import type { IKitReviewRepository } from '@/domain/repositories/IKitReviewRepository'
import { Result, ok, err, AppError } from '@/domain/shared/Result'

/**
 * Use case: el admin borra una reseña de kit/combo. Borra también su foto; si el almacenamiento
 * falla, la reseña ya está borrada y la foto queda huérfana (no bloquea). Devuelve el slug del kit
 * para invalidar su caché.
 */
export class DeleteKitReview {
  constructor(
    private readonly reviewRepo: IKitReviewRepository,
    private readonly imageStorage: IReviewImageStorage,
  ) {}

  async execute(id: string): Promise<Result<{ kitSlug: string }>> {
    try {
      const deleted = await this.reviewRepo.delete(id)
      if (!deleted) return err(new AppError('NOT_FOUND', 'Reseña no encontrada'))
      if (deleted.imagePublicId) await this.imageStorage.delete(deleted.imagePublicId).catch(() => undefined)
      return ok({ kitSlug: deleted.kitSlug })
    } catch (e) {
      return err(new AppError('INTERNAL_ERROR', 'No se pudo borrar la reseña', e))
    }
  }
}
