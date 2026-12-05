/**
 * Crear (`id === 'nuevo'`) o editar un kit o combo. Lo usan `/admin/kits/[id]` y
 * `/admin/combos/[id]` (README §35.3). Si el id es de otro tipo, redirige a su ruta.
 */
import { notFound, redirect } from 'next/navigation'
import type { KitKind } from '@h2r/domain'
import { prisma } from '@/infrastructure/database/prisma-client'
import { KitEditForm, type KitItemDraft, type KitModelOption } from '@/components/admin/KitEditForm'

export async function KitEditPage({ id, kind }: { id: string; kind: KitKind }) {
  const isNew = id === 'nuevo'

  const [kitRow, models] = await Promise.all([
    isNew
      ? null
      : prisma.kit.findUnique({
          where: { id },
          include: {
            items: {
              orderBy: { order: 'asc' },
              include: { product: { select: { id: true, name: true, sku: true, price: true, stock: true, isActive: true, images: true } } },
            },
          },
        }),
    prisma.motorcycleModel.findMany({
      where: { isActive: true },
      orderBy: [{ brand: { order: 'asc' } }, { name: 'asc' }],
      select: { id: true, name: true, brand: { select: { slug: true, name: true } } },
    }),
  ])

  if (!isNew && (!kitRow || kitRow.deletedAt)) notFound()
  if (kitRow && kitRow.kind !== kind) redirect(`${kitRow.kind === 'COMBO' ? '/admin/combos' : '/admin/kits'}/${kitRow.id}`)
  const isCombo = kind === 'COMBO'

  const modelOptions: KitModelOption[] = models.map((m) => ({
    id: m.id, name: m.name, brandSlug: m.brand.slug, brandName: m.brand.name,
  }))

  const kit = kitRow
    ? {
        id: kitRow.id,
        name: kitRow.name,
        slug: kitRow.slug,
        description: kitRow.description,
        discountCents: kitRow.discountCents,
        modelId: kitRow.modelId,
        desktopImage: kitRow.desktopImageUrl && kitRow.desktopImagePublicId
          ? { url: kitRow.desktopImageUrl, publicId: kitRow.desktopImagePublicId } : null,
        mobileImage: kitRow.mobileImageUrl && kitRow.mobileImagePublicId
          ? { url: kitRow.mobileImageUrl, publicId: kitRow.mobileImagePublicId } : null,
        isActive: kitRow.isActive,
        items: kitRow.items.map(
          (i): KitItemDraft => ({
            productId: i.product.id,
            name: i.product.name,
            sku: i.product.sku,
            price: i.product.price,
            stock: i.product.stock,
            isActive: i.product.isActive,
            image: i.product.images[0] ?? null,
            quantity: i.quantity,
          }),
        ),
      }
    : undefined

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.18em] text-white/25 uppercase mb-1">Catálogo</p>
        <h1 className="text-2xl font-bold text-white tracking-tight">{isNew ? (isCombo ? 'Nuevo combo' : 'Nuevo kit') : kit!.name}</h1>
      </div>
      <KitEditForm kit={kit} modelOptions={modelOptions} kind={kind} />
    </div>
  )
}
