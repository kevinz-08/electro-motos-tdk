import { Injectable } from '@nestjs/common'
import type { CreateReviewInput, IReviewRepository, ProductReview } from '@h2r/domain'
import { PrismaService } from '../database/prisma.service'

function isUniqueConstraintError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2002'
}

/** Reseñas abiertas (README §35.4). */
@Injectable()
export class PrismaReviewRepository implements IReviewRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findReviewableProductSlug(productId: string): Promise<string | null> {
    const p = await this.prisma.client.product.findFirst({
      where: { id: productId, isActive: true, deletedAt: null },
      select: { slug: true },
    })
    return p?.slug ?? null
  }

  async existsForEmail(productId: string, email: string): Promise<boolean> {
    const r = await this.prisma.client.productReview.findUnique({
      where: { productId_email: { productId, email } },
      select: { id: true },
    })
    return r !== null
  }

  async create(input: CreateReviewInput): Promise<ProductReview | 'DUPLICATE'> {
    try {
      return await this.prisma.client.productReview.create({ data: input })
    } catch (e) {
      if (isUniqueConstraintError(e)) return 'DUPLICATE'
      throw e
    }
  }

  async delete(id: string): Promise<{ imagePublicId: string | null; productSlug: string } | null> {
    const r = await this.prisma.client.productReview.findUnique({
      where: { id },
      select: { imagePublicId: true, product: { select: { slug: true } } },
    })
    if (!r) return null
    await this.prisma.client.productReview.delete({ where: { id } })
    return { imagePublicId: r.imagePublicId, productSlug: r.product.slug }
  }
}
