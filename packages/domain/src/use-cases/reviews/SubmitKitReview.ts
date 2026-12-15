import type { IReviewImageStorage, ReviewImageInput } from '@/domain/repositories/IReviewRepository'
import type { IKitReviewRepository, KitReview } from '@/domain/repositories/IKitReviewRepository'
import { publicAuthorName } from '@/domain/entities/ProductReview'
import { validateReviewFields } from '@/domain/use-cases/reviews/reviewValidation'
import { Result, ok, err, AppError } from '@/domain/shared/Result'

export interface SubmitKitReviewInput {
  kitId: string
  rating: number
  /** Nombre tal como lo escribió la persona; se publica como "Carlos P.". */
  name: string
  email: string
  comment: string
  image?: ReviewImageInput | null
}

export interface SubmitKitReviewOutput {
  review: KitReview
  /** Slug del kit/combo, para invalidar su caché. */
  kitSlug: string
}

/**
 * Use case: publicar una reseña abierta de un kit o combo.
 *
 * Mismas reglas que SubmitProductReview (validateReviewFields): rating 1–5, nombre, correo,
 * comentario y foto opcional. Además: el kit existe y está activo, una reseña por correo y kit,
 * se publica al instante, y la foto se sube SOLO si todo lo anterior pasó (y se borra si la
 * reseña no se guarda). Nunca lanza: devuelve `Result`.
 */
export class SubmitKitReview {
  constructor(
    private readonly reviewRepo: IKitReviewRepository,
    private readonly imageStorage: IReviewImageStorage,
  ) {}

  async execute(input: SubmitKitReviewInput): Promise<Result<SubmitKitReviewOutput>> {
    const fields = validateReviewFields(input)
    if (!fields.ok) return fields
    const { name, email, comment } = fields.value

    try {
      const kitSlug = await this.reviewRepo.findReviewableKitSlug(input.kitId)
      if (!kitSlug) return err(new AppError('NOT_FOUND', 'Kit no encontrado'))

      if (await this.reviewRepo.existsForEmail(input.kitId, email)) {
        return err(new AppError('VALIDATION_ERROR', 'Ya dejaste una reseña de este kit con ese correo'))
      }

      const uploaded = input.image ? await this.imageStorage.upload(input.image, input.kitId) : null

      const created = await this.reviewRepo.create({
        kitId: input.kitId,
        rating: input.rating,
        authorName: publicAuthorName(name),
        email,
        comment,
        imageUrl: uploaded?.url ?? null,
        imagePublicId: uploaded?.publicId ?? null,
      }).catch(async (e: unknown) => {
        if (uploaded) await this.imageStorage.delete(uploaded.publicId).catch(() => undefined)
        throw e
      })

      if (created === 'DUPLICATE') {
        if (uploaded) await this.imageStorage.delete(uploaded.publicId).catch(() => undefined)
        return err(new AppError('VALIDATION_ERROR', 'Ya dejaste una reseña de este kit con ese correo'))
      }
      return ok({ review: created, kitSlug })
    } catch (e) {
      return err(new AppError('INTERNAL_ERROR', 'No se pudo guardar la reseña', e))
    }
  }
}
