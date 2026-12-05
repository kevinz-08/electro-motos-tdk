/**
 * `/admin/resenas` — reseñas abiertas publicadas (README §35.4).
 *
 * Las reseñas se publican al instante; aquí el admin las revisa y borra las que no sirvan.
 * Lee Prisma directo (patrón SSR del admin). Filtros por URL: ?q= (nombre del producto),
 * ?rating= (1–5) y ?page=.
 */
import type { Metadata } from 'next'
import { OPEN_REVIEW_WHERE } from '@h2r/domain'
import { prisma } from '@/infrastructure/database/prisma-client'
import { ReviewAdminList, type AdminReviewRow } from '@/components/admin/ReviewAdminList'

export const metadata: Metadata = { title: 'Reseñas' }

const PAGE_SIZE = 50

interface PageProps {
  searchParams: Promise<{ q?: string; rating?: string; page?: string }>
}

export default async function AdminReviewsPage({ searchParams }: PageProps) {
  const params = await searchParams
  const q = params.q?.trim() ?? ''
  const stars = Number(params.rating)
  const rating = Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : null
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1)

  const where = {
    ...OPEN_REVIEW_WHERE,
    ...(rating ? { rating } : {}),
    ...(q ? { product: { name: { contains: q, mode: 'insensitive' as const } } } : {}),
  }

  const [rows, total, allCount] = await Promise.all([
    prisma.productReview.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { product: { select: { name: true, slug: true } } },
    }),
    prisma.productReview.count({ where }),
    prisma.productReview.count({ where: OPEN_REVIEW_WHERE }),
  ])

  const reviews: AdminReviewRow[] = rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    authorName: r.authorName,
    email: r.email,
    imageUrl: r.imageUrl,
    createdAt: r.createdAt.toISOString(),
    productName: r.product.name,
    productSlug: r.product.slug,
  }))

  return (
    <ReviewAdminList
      reviews={reviews}
      total={total}
      allCount={allCount}
      page={page}
      pageSize={PAGE_SIZE}
      filters={{ q, rating }}
    />
  )
}
