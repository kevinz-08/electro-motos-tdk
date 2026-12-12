import type { IReviewImageStorage, IReviewRepository, ReviewImageInput } from '@/domain/repositories/IReviewRepository'
import { publicAuthorName, type ProductReview } from '@/domain/entities/ProductReview'
import { validateReviewFields } from '@/domain/use-cases/reviews/reviewValidation'
import { Result, ok, err, AppError } from '@/domain/shared/Result'

export interface SubmitProductReviewInput {
  productId: string
  rating: number
  /** Nombre tal como lo escribió la persona; se publica como "Carlos P.". */
  name: string
  email: string
  comment: string
  image?: ReviewImageInput | null
}

export interface SubmitProductReviewOutput {
  review: ProductReview
  /** Slug del producto, para invalidar su caché. */
  productSlug: string
}

/**
 * Use case: publicar una reseña abierta (README §35.4).
 *
 * Reglas:
 *   1. rating entero 1–5; nombre 2–60; correo válido; comentario 10–500 caracteres.
 *   2. Imagen opcional: una sola, JPEG/PNG/WEBP por su firma de bytes, máx. 5 MB.
 *   3. El producto existe, está activo y no está en la papelera.
 *   4. Una reseña por correo y producto.
 *   5. Se publica al instante (no hay moderación previa; el admin puede borrarla).
 *   6. La imagen se sube SOLO si todo lo anterior pasó, y se borra si la reseña no se guarda.
 *
 * Nunca lanza: devuelve `Result`.
 */
export class SubmitProductReview {
  constructor(
    private readonly reviewRepo: IReviewRepository,
    private readonly imageStorage: IReviewImageStorage,
  ) {}

  async execute(input: SubmitProductReviewInput): Promise<Result<SubmitProductReviewOutput>> {
    const fields = validateReviewFields(input)
    if (!fields.ok) return fields
    const { name, email, comment } = fields.value

    try {
      const productSlug = await this.reviewRepo.findReviewableProductSlug(input.productId)
      if (!productSlug) return err(new AppError('NOT_FOUND', 'Producto no encontrado'))

      if (await this.reviewRepo.existsForEmail(input.productId, email)) {
        return err(new AppError('VALIDATION_ERROR', 'Ya dejaste una reseña de este producto con ese correo'))
      }

      const uploaded = input.image ? await this.imageStorage.upload(input.image, input.productId) : null

      const created = await this.reviewRepo.create({
        productId: input.productId,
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
        return err(new AppError('VALIDATION_ERROR', 'Ya dejaste una reseña de este producto con ese correo'))
      }
      return ok({ review: created, productSlug })
    } catch (e) {
      return err(new AppError('INTERNAL_ERROR', 'No se pudo guardar la reseña', e))
    }
  }
}
