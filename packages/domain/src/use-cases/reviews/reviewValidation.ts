import type { ReviewImageInput } from '@/domain/repositories/IReviewRepository'
import {
  REVIEW_AUTHOR_MAX_LENGTH,
  REVIEW_AUTHOR_MIN_LENGTH,
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_COMMENT_MIN_LENGTH,
  REVIEW_IMAGE_MAX_BYTES,
  detectReviewImageType,
  isValidReviewEmail,
} from '@/domain/entities/ProductReview'
import { Result, ok, err, AppError } from '@/domain/shared/Result'

export interface ReviewFieldsInput {
  rating: number
  /** Nombre tal como lo escribió la persona. */
  name: string
  email: string
  comment: string
  image?: ReviewImageInput | null
}

export interface ValidReviewFields {
  /** Nombre normalizado (espacios colapsados), todavía sin abreviar. */
  name: string
  /** Correo en minúsculas. */
  email: string
  comment: string
}

/**
 * Reglas de forma de una reseña abierta (README §35.4), comunes a productos y a kits/combos:
 *   1. rating entero 1–5; nombre 2–60; correo válido; comentario 10–500 caracteres.
 *   2. Imagen opcional: una sola, JPEG/PNG/WEBP por su firma de bytes, máx. 5 MB.
 */
export function validateReviewFields(input: ReviewFieldsInput): Result<ValidReviewFields> {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return err(new AppError('VALIDATION_ERROR', 'La calificación debe ser de 1 a 5 estrellas'))
  }
  const name = input.name.trim().replace(/\s+/g, ' ')
  if (name.length < REVIEW_AUTHOR_MIN_LENGTH || name.length > REVIEW_AUTHOR_MAX_LENGTH) {
    return err(new AppError('VALIDATION_ERROR', `El nombre debe tener entre ${REVIEW_AUTHOR_MIN_LENGTH} y ${REVIEW_AUTHOR_MAX_LENGTH} caracteres`))
  }
  const email = input.email.trim().toLowerCase()
  if (!isValidReviewEmail(email)) {
    return err(new AppError('VALIDATION_ERROR', 'Ingresa un correo electrónico válido'))
  }
  const comment = input.comment.trim()
  if (comment.length < REVIEW_COMMENT_MIN_LENGTH || comment.length > REVIEW_COMMENT_MAX_LENGTH) {
    return err(new AppError('VALIDATION_ERROR', `La reseña debe tener entre ${REVIEW_COMMENT_MIN_LENGTH} y ${REVIEW_COMMENT_MAX_LENGTH} caracteres`))
  }
  if (input.image) {
    if (input.image.size > REVIEW_IMAGE_MAX_BYTES) {
      return err(new AppError('VALIDATION_ERROR', 'La imagen supera el máximo de 5 MB'))
    }
    if (!detectReviewImageType(input.image.data)) {
      return err(new AppError('VALIDATION_ERROR', 'La imagen debe ser JPG, PNG o WEBP'))
    }
  }
  return ok({ name, email, comment })
}
