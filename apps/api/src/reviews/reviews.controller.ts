import {
  BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Inject, Ip, Param, Post, Query,
  UploadedFile, UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Throttle } from '@nestjs/throttler'
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  DeleteKitReview, DeleteProductReview, IKitReviewRepository, IReviewRepository, OPEN_REVIEW_WHERE,
  REVIEW_IMAGE_MAX_BYTES, SubmitKitReview, SubmitProductReview,
} from '@h2r/domain'
import { KIT_REVIEW_REPOSITORY, REVIEW_REPOSITORY } from '../infrastructure/injection-tokens'
import { PrismaService } from '../infrastructure/database/prisma.service'
import { ReviewImageStorageService } from '../infrastructure/services/ReviewImageStorageService'
import { StorefrontCacheService } from '../infrastructure/services/StorefrontCacheService'
import { TurnstileService } from '../infrastructure/services/TurnstileService'
import { Public } from '../auth/decorators/public.decorator'
import { Roles } from '../auth/decorators/roles.decorator'
import { SubmitKitReviewDto, SubmitReviewDto } from './dto/submit-review.dto'

/** Mismos valores que CACHE_TAGS.reviews / CACHE_TAGS.home / productTag() de apps/web. */
const REVIEWS_TAG = 'reviews'
const HOME_TAG = 'home'
const productTag = (slug: string) => `product:${slug}`
/** Mismo valor que CACHE_TAGS.kits de apps/web: las fichas de kits/combos cuelgan de este tag. */
const KITS_TAG = 'kits'

const ADMIN_PAGE_SIZE = 50

/**
 * Reseñas abiertas (README §35.4): cualquiera publica desde la ficha (al instante) y el
 * admin borra las que no sirvan.
 */
@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(
    @Inject(REVIEW_REPOSITORY) private readonly reviewRepo: IReviewRepository,
    private readonly prisma: PrismaService,
    private readonly imageStorage: ReviewImageStorageService,
    private readonly turnstile: TurnstileService,
    private readonly storefrontCache: StorefrontCacheService,
    @Inject(KIT_REVIEW_REPOSITORY) private readonly kitReviewRepo: IKitReviewRepository,
  ) {}

  @Post('reviews')
  @Public()
  @HttpCode(201)
  // Endpoint abierto y con subida de archivos: límite estricto por IP.
  @Throttle({ default: { ttl: 600_000, limit: 3 } })
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Publicar una reseña (multipart; campo opcional "image")' })
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: REVIEW_IMAGE_MAX_BYTES, files: 1 } }))
  async submit(
    @Body() dto: SubmitReviewDto,
    @UploadedFile() image: { buffer: Buffer; size: number } | undefined,
    @Ip() ip: string,
  ) {
    // Campo trampa con contenido = bot. Se responde como si nada para no darle pistas.
    if (dto.website?.trim()) return { ok: true }

    if (!(await this.turnstile.verify(dto.turnstileToken, ip))) {
      throw new ForbiddenException('No pudimos verificar que eres una persona. Recarga la página e inténtalo de nuevo.')
    }

    const result = await new SubmitProductReview(this.reviewRepo, this.imageStorage).execute({
      productId: dto.productId,
      rating: dto.rating,
      name: dto.name,
      email: dto.email,
      comment: dto.comment,
      image: image ? { data: new Uint8Array(image.buffer), size: image.size } : null,
    })
    if (!result.ok) throw result.error

    await this.storefrontCache.revalidateTags([REVIEWS_TAG, HOME_TAG, productTag(result.value.productSlug)])
    const { review } = result.value
    return {
      id: review.id,
      rating: review.rating,
      authorName: review.authorName,
      comment: review.comment,
      imageUrl: review.imageUrl,
      createdAt: review.createdAt,
    }
  }

  @Get('admin/reviews')
  @Roles('ADMIN')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Listar reseñas (filtros: q = nombre del producto, rating, page)' })
  async list(@Query('q') q?: string, @Query('rating') rating?: string, @Query('page') page?: string) {
    const stars = Number(rating)
    const where = {
      ...OPEN_REVIEW_WHERE,
      ...(Number.isInteger(stars) && stars >= 1 && stars <= 5 ? { rating: stars } : {}),
      ...(q?.trim() ? { product: { name: { contains: q.trim(), mode: 'insensitive' as const } } } : {}),
    }
    const current = Math.max(1, Number.parseInt(page ?? '1', 10) || 1)
    const [items, total] = await Promise.all([
      this.prisma.client.productReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (current - 1) * ADMIN_PAGE_SIZE,
        take: ADMIN_PAGE_SIZE,
        include: { product: { select: { name: true, slug: true } } },
      }),
      this.prisma.client.productReview.count({ where }),
    ])
    return { items, total, page: current, pageSize: ADMIN_PAGE_SIZE }
  }

  @Delete('admin/reviews/:id')
  @Roles('ADMIN')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Borrar una reseña (y su foto)' })
  async remove(@Param('id') id: string) {
    if (!id) throw new BadRequestException('Falta el id')
    const result = await new DeleteProductReview(this.reviewRepo, this.imageStorage).execute(id)
    if (!result.ok) throw result.error
    await this.storefrontCache.revalidateTags([REVIEWS_TAG, HOME_TAG, productTag(result.value.productSlug)])
    return { success: true }
  }

  // ── Reseñas de kits y combos ───────────────────────────────────────────────

  @Post('kit-reviews')
  @Public()
  @HttpCode(201)
  // Endpoint abierto y con subida de archivos: mismo límite estricto por IP que las reseñas de producto.
  @Throttle({ default: { ttl: 600_000, limit: 3 } })
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Publicar una reseña de un kit o combo (multipart; campo opcional "image")' })
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: REVIEW_IMAGE_MAX_BYTES, files: 1 } }))
  async submitKit(
    @Body() dto: SubmitKitReviewDto,
    @UploadedFile() image: { buffer: Buffer; size: number } | undefined,
    @Ip() ip: string,
  ) {
    if (dto.website?.trim()) return { ok: true }

    if (!(await this.turnstile.verify(dto.turnstileToken, ip))) {
      throw new ForbiddenException('No pudimos verificar que eres una persona. Recarga la página e inténtalo de nuevo.')
    }

    const result = await new SubmitKitReview(this.kitReviewRepo, this.imageStorage).execute({
      kitId: dto.kitId,
      rating: dto.rating,
      name: dto.name,
      email: dto.email,
      comment: dto.comment,
      image: image ? { data: new Uint8Array(image.buffer), size: image.size } : null,
    })
    if (!result.ok) throw result.error

    await this.storefrontCache.revalidateTags([REVIEWS_TAG, KITS_TAG])
    const { review } = result.value
    return {
      id: review.id,
      rating: review.rating,
      authorName: review.authorName,
      comment: review.comment,
      imageUrl: review.imageUrl,
      createdAt: review.createdAt,
    }
  }

  @Get('admin/kit-reviews')
  @Roles('ADMIN')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Listar reseñas de kits y combos (filtros: q = nombre del kit, rating, page)' })
  async listKit(@Query('q') q?: string, @Query('rating') rating?: string, @Query('page') page?: string) {
    const stars = Number(rating)
    const where = {
      ...(Number.isInteger(stars) && stars >= 1 && stars <= 5 ? { rating: stars } : {}),
      ...(q?.trim() ? { kit: { name: { contains: q.trim(), mode: 'insensitive' as const } } } : {}),
    }
    const current = Math.max(1, Number.parseInt(page ?? '1', 10) || 1)
    const [items, total] = await Promise.all([
      this.prisma.client.kitReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (current - 1) * ADMIN_PAGE_SIZE,
        take: ADMIN_PAGE_SIZE,
        include: { kit: { select: { name: true, slug: true, kind: true } } },
      }),
      this.prisma.client.kitReview.count({ where }),
    ])
    return { items, total, page: current, pageSize: ADMIN_PAGE_SIZE }
  }

  @Delete('admin/kit-reviews/:id')
  @Roles('ADMIN')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Borrar una reseña de kit/combo (y su foto)' })
  async removeKit(@Param('id') id: string) {
    if (!id) throw new BadRequestException('Falta el id')
    const result = await new DeleteKitReview(this.kitReviewRepo, this.imageStorage).execute(id)
    if (!result.ok) throw result.error
    await this.storefrontCache.revalidateTags([REVIEWS_TAG, KITS_TAG])
    return { success: true }
  }
}
