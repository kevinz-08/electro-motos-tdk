import { Injectable } from '@nestjs/common'
import type { CreateKitReviewInput, IKitReviewRepository, KitReview } from '@h2r/domain'
import { PrismaService } from '../database/prisma.service'

function isUniqueConstraintError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2002'
}

/** Reseñas abiertas de kits y combos (misma mecánica que PrismaReviewRepository). */
@Injectable()
export class PrismaKitReviewRepository implements IKitReviewRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findReviewableKitSlug(kitId: string): Promise<string | null> {
    const k = await this.prisma.client.kit.findFirst({
      where: { id: kitId, isActive: true, deletedAt: null },
      select: { slug: true },
    })
    return k?.slug ?? null
  }

  async existsForEmail(kitId: string, email: string): Promise<boolean> {
    const r = await this.prisma.client.kitReview.findUnique({
      where: { kitId_email: { kitId, email } },
      select: { id: true },
    })
    return r !== null
  }

  async create(input: CreateKitReviewInput): Promise<KitReview | 'DUPLICATE'> {
    try {
      return await this.prisma.client.kitReview.create({ data: input })
    } catch (e) {
      if (isUniqueConstraintError(e)) return 'DUPLICATE'
      throw e
    }
  }

  async delete(id: string): Promise<{ imagePublicId: string | null; kitSlug: string } | null> {
    const r = await this.prisma.client.kitReview.findUnique({
      where: { id },
      select: { imagePublicId: true, kit: { select: { slug: true } } },
    })
    if (!r) return null
    await this.prisma.client.kitReview.delete({ where: { id } })
    return { imagePublicId: r.imagePublicId, kitSlug: r.kit.slug }
  }
}
