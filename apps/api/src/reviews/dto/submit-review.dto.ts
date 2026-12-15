import { Type } from 'class-transformer'
import { IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { REVIEW_AUTHOR_MAX_LENGTH, REVIEW_COMMENT_MAX_LENGTH, REVIEW_EMAIL_MAX_LENGTH } from '@h2r/domain'

/**
 * Reseña abierta (README §35.4). Llega como multipart/form-data (campo `image` aparte):
 * todos los campos vienen como texto, por eso `rating` se convierte con @Type.
 * Las reglas finas (largos mínimos, correo, imagen) las aplica SubmitProductReview.
 */
export class SubmitReviewDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(64)
  productId: string

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number) @IsInt() @Min(1) @Max(5)
  rating: number

  @ApiProperty({ maxLength: REVIEW_AUTHOR_MAX_LENGTH })
  @IsString() @IsNotEmpty() @MaxLength(REVIEW_AUTHOR_MAX_LENGTH)
  name: string

  @ApiProperty() @IsEmail({}, { message: 'Ingresa un correo electrónico válido' }) @MaxLength(REVIEW_EMAIL_MAX_LENGTH)
  email: string

  @ApiProperty({ maxLength: REVIEW_COMMENT_MAX_LENGTH })
  @IsString() @IsNotEmpty() @MaxLength(REVIEW_COMMENT_MAX_LENGTH)
  comment: string

  @ApiPropertyOptional({ description: 'Token de Cloudflare Turnstile' })
  @IsOptional() @IsString() @MaxLength(4096)
  turnstileToken?: string

  /** Campo trampa: invisible para personas. Si llega con texto, es un bot. */
  @ApiPropertyOptional({ description: 'No usar (antispam)' })
  @IsOptional() @IsString() @MaxLength(500)
  website?: string
}

/** Reseña abierta de un kit o combo: igual que SubmitReviewDto pero ligada a `kitId`. */
export class SubmitKitReviewDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(64)
  kitId: string

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number) @IsInt() @Min(1) @Max(5)
  rating: number

  @ApiProperty({ maxLength: REVIEW_AUTHOR_MAX_LENGTH })
  @IsString() @IsNotEmpty() @MaxLength(REVIEW_AUTHOR_MAX_LENGTH)
  name: string

  @ApiProperty() @IsEmail({}, { message: 'Ingresa un correo electrónico válido' }) @MaxLength(REVIEW_EMAIL_MAX_LENGTH)
  email: string

  @ApiProperty({ maxLength: REVIEW_COMMENT_MAX_LENGTH })
  @IsString() @IsNotEmpty() @MaxLength(REVIEW_COMMENT_MAX_LENGTH)
  comment: string

  @ApiPropertyOptional({ description: 'Token de Cloudflare Turnstile' })
  @IsOptional() @IsString() @MaxLength(4096)
  turnstileToken?: string

  /** Campo trampa: invisible para personas. Si llega con texto, es un bot. */
  @ApiPropertyOptional({ description: 'No usar (antispam)' })
  @IsOptional() @IsString() @MaxLength(500)
  website?: string
}
