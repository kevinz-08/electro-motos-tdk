/**
 * Lectura pública de los kits (docs/seo/plan-kits.md, Fase 4 ítem 8).
 *
 * Solo SSR: lee Prisma directo, como el resto de las lecturas de la tienda.
 * Precio y disponibilidad se calculan aquí con las mismas funciones puras del
 * dominio que usa el panel admin — nunca dos fórmulas para el mismo número.
 *
 * Un kit solo se considera visible si `computeKitAvailability(...) > 0` y está
 * activo y no borrado (`isKitVisible`). Todo lo que devuelven estas funciones
 * ya viene filtrado: quien las llama no vuelve a decidir visibilidad.
 */
import { prisma } from '@/infrastructure/database/prisma-client'
import {
  computeKitAvailability,
  computeKitPrice,
  isKitVisible,
  type KitKind,
  type KitModelRef,
} from '@h2r/domain'

const KIT_ITEM_SELECT = {
  quantity: true,
  order: true,
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      sku: true,
      price: true,
      stock: true,
      isActive: true,
      deletedAt: true,
      images: true,
      category: { select: { name: true } },
      fitments: {
        where: { verified: true },
        select: {
          yearFrom: true,
          yearTo: true,
          model: { select: { slug: true, brand: { select: { slug: true } } } },
        },
      },
    },
  },
} as const

const KIT_INCLUDE = {
  items: { orderBy: { order: 'asc' as const }, select: KIT_ITEM_SELECT },
  model: { select: { name: true, brand: { select: { name: true } } } },
}

/** Un producto dentro de un kit, ya listo para pintar y para agregar al carrito. */
export interface KitItemSummary {
  productId: string
  name: string
  slug: string
  sku: string
  price: number
  stock: number
  quantity: number
  image: string | null
  /** Categoría del producto. En los combos agrupa los productos por parte de la moto. */
  categoryName: string | null
  models: KitModelRef[]
}

export interface KitSummary {
  id: string
  name: string
  slug: string
  /** KIT (/kits) o COMBO (/combos). */
  kind: KitKind
  description: string | null
  modelId: string | null
  /** "Bajaj Pulsar NS200" si el kit/combo está asociado a una moto. */
  modelLabel: string | null
  itemsTotal: number
  discountCents: number
  price: number
  availableUnits: number
  /**
   * Imagen del kit por tamaño de pantalla. Cadena de respaldo: la propia de esa variante →
   * la de la otra variante → la foto del primer producto (`imageIsFallback`). Null solo si
   * el kit no tiene imagen propia y su primer producto tampoco.
   */
  imageDesktop: string | null
  imageMobile: string | null
  /** true cuando la imagen es la foto de un producto (cuadrada, fondo blanco), no un banner del kit. */
  imageIsFallback: boolean
  items: KitItemSummary[]
}

function toSummary(kit: {
  id: string; name: string; slug: string; kind: KitKind; description: string | null; discountCents: number
  modelId: string | null; isActive: boolean; deletedAt: Date | null
  model?: { name: string; brand: { name: string } } | null
  desktopImageUrl: string | null; mobileImageUrl: string | null
  items: Array<{
    quantity: number
    product: {
      id: string; name: string; slug: string; sku: string; price: number; stock: number
      isActive: boolean; deletedAt: Date | null; images: string[]
      category: { name: string } | null
      fitments: Array<{ yearFrom: number | null; yearTo: number | null; model: { slug: string; brand: { slug: string } } }>
    }
  }>
}): KitSummary | null {
  const itemsTotal = kit.items.reduce((sum, i) => sum + i.product.price * i.quantity, 0)
  const availableUnits = computeKitAvailability(kit.items.map((i) => ({ quantity: i.quantity, ...i.product })))
  if (!isKitVisible(kit, availableUnits)) return null

  const ownDesktop = kit.desktopImageUrl ?? kit.mobileImageUrl
  const ownMobile = kit.mobileImageUrl ?? kit.desktopImageUrl
  const productImage = kit.items[0]?.product.images[0] ?? null

  return {
    id: kit.id,
    name: kit.name,
    slug: kit.slug,
    kind: kit.kind,
    description: kit.description,
    modelId: kit.modelId,
    modelLabel: kit.model ? `${kit.model.brand.name} ${kit.model.name}` : null,
    itemsTotal,
    discountCents: kit.discountCents,
    price: computeKitPrice(itemsTotal, kit.discountCents),
    availableUnits,
    imageDesktop: ownDesktop ?? productImage,
    imageMobile: ownMobile ?? productImage,
    imageIsFallback: !ownDesktop && !ownMobile,
    items: kit.items.map((i) => ({
      productId: i.product.id,
      name: i.product.name,
      slug: i.product.slug,
      sku: i.product.sku,
      price: i.product.price,
      stock: i.product.stock,
      quantity: i.quantity,
      image: i.product.images[0] ?? null,
      categoryName: i.product.category?.name ?? null,
      models: i.product.fitments.map((f) => ({
        brandSlug: f.model.brand.slug,
        modelSlug: f.model.slug,
        yearFrom: f.yearFrom,
        yearTo: f.yearTo,
      })),
    })),
  }
}

/** Kits y combos visibles asociados a un modelo de moto, para su hub. */
export async function findKitsByModel(modelId: string): Promise<KitSummary[]> {
  const kits = await prisma.kit.findMany({
    where: { modelId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    include: KIT_INCLUDE,
  })
  return kits.flatMap((k) => {
    const s = toSummary(k)
    return s ? [s] : []
  })
}

/**
 * Un kit o combo por su slug, para `/kits/[slug]` y `/combos/[slug]`. `null` si no existe o no
 * está visible. La página compara `kind` con su ruta y redirige si no coincide.
 */
export async function findKitBySlug(slug: string): Promise<KitSummary | null> {
  const kit = await prisma.kit.findUnique({
    where: { slug },
    include: KIT_INCLUDE,
  })
  return kit ? toSummary(kit) : null
}

/** Todos los kits (o combos) visibles, para `/kits`, `/combos` y sus sitemaps. */
export async function findAllVisibleKits(kind: KitKind = 'KIT'): Promise<KitSummary[]> {
  const kits = await prisma.kit.findMany({
    where: { deletedAt: null, isActive: true, kind },
    orderBy: { createdAt: 'desc' },
    include: KIT_INCLUDE,
  })
  return kits.flatMap((k) => {
    const s = toSummary(k)
    return s ? [s] : []
  })
}

/** Nombre, slug y tipo de los kits/combos visibles que incluyen este producto — mención en la ficha. */
export async function findKitsContainingProduct(productId: string): Promise<Array<{ name: string; slug: string; kind: KitKind }>> {
  const kits = await prisma.kit.findMany({
    where: { deletedAt: null, isActive: true, items: { some: { productId } } },
    include: KIT_INCLUDE,
  })
  return kits.flatMap((k) => {
    const s = toSummary(k)
    return s ? [{ name: s.name, slug: s.slug, kind: s.kind }] : []
  })
}
