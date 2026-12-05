import { ConflictException, Injectable } from '@nestjs/common'
import {
  DuplicateIdentity,
  IProductDuplicator,
  IProductRepository,
  PaginatedProducts,
  Product,
  ProductFilters,
  MotorcycleCompatibility,
} from '@h2r/domain'
import { PrismaService } from '../database/prisma.service'

/**
 * `@h2r/database` solo re-exporta `Prisma` como tipo (`export type { Prisma }`),
 * así que no sirve para `instanceof` en runtime. Detectamos P2002 por duck-typing.
 */
function isUniqueConstraintError(e: unknown): e is { code: 'P2002'; meta?: { target?: string[] } } {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2002'
}

function throwFriendlyConflict(e: unknown): never {
  if (isUniqueConstraintError(e)) {
    const field = e.meta?.target?.includes('sku') ? 'SKU' : 'slug'
    throw new ConflictException(`Ya existe un producto con ese ${field}`)
  }
  throw e
}

type PrismaProductRow = {
  id: string; name: string; slug: string; description: string
  price: number; compareAtPrice: number | null; stock: number; soldCount: number; storeRecommendations: number; sku: string; images: string[]
  isActive: boolean; categoryId: string; createdAt: Date; updatedAt: Date; deletedAt: Date | null
  weightKg: number | null; heightCm: number | null; widthCm: number | null; lengthCm: number | null
  compatible?: Array<{ id: string; productId: string; brand: string; model: string; year: number | null }>
  category?: { parentId: string | null } | null
}

function toDomain(p: PrismaProductRow): Product {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    stock: p.stock,
    soldCount: p.soldCount,
    storeRecommendations: p.storeRecommendations,
    sku: p.sku,
    images: p.images,
    isActive: p.isActive,
    weightKg: p.weightKg,
    heightCm: p.heightCm,
    widthCm: p.widthCm,
    lengthCm: p.lengthCm,
    categoryId: p.categoryId,
    parentCategoryId: p.category?.parentId ?? null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    deletedAt: p.deletedAt,
    compatible: p.compatible?.map(
      (c): MotorcycleCompatibility => ({ id: c.id, brand: c.brand, model: c.model, year: c.year ?? 0 }),
    ),
  }
}

@Injectable()
export class PrismaProductRepository implements IProductRepository, IProductDuplicator {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Product | null> {
    const p = await this.prisma.client.product.findUnique({
      where: { id, deletedAt: null },
      include: { compatible: true, category: { select: { parentId: true } } },
    })
    return p ? toDomain(p) : null
  }

  async findBySlug(slug: string): Promise<Product | null> {
    const p = await this.prisma.client.product.findUnique({
      where: { slug, deletedAt: null },
      include: { compatible: true },
    })
    return p ? toDomain(p) : null
  }

  async findBySku(sku: string): Promise<Product | null> {
    const p = await this.prisma.client.product.findUnique({
      where: { sku, deletedAt: null },
      include: { compatible: true },
    })
    return p ? toDomain(p) : null
  }

  async findAll(filters: ProductFilters): Promise<PaginatedProducts> {
    const page  = filters.page  ?? 1
    const limit = filters.limit ?? 12
    const skip  = (page - 1) * limit

    let categoryIdFilter: { in: string[] } | undefined
    if (filters.categorySlug) {
      const cat = await this.prisma.client.category.findUnique({
        where: { slug: filters.categorySlug },
        include: { children: { select: { id: true } } },
      })
      if (cat) {
        categoryIdFilter = { in: [cat.id, ...cat.children.map((c) => c.id)] }
      }
    }

    const where = {
      deletedAt: null,
      ...(!filters.includeInactive && { isActive: true }),
      ...(filters.inStock  && { stock: { gt: 0 } }),
      ...(categoryIdFilter && { categoryId: categoryIdFilter }),
      ...(filters.search && {
        OR: [
          { name:        { contains: filters.search, mode: 'insensitive' as const } },
          { description: { contains: filters.search, mode: 'insensitive' as const } },
          { sku:         { contains: filters.search, mode: 'insensitive' as const } },
        ],
      }),
      ...(filters.minPrice !== undefined && { price: { gte: filters.minPrice } }),
      ...(filters.maxPrice !== undefined && { price: { lte: filters.maxPrice } }),
    }

    const [items, total] = await Promise.all([
      this.prisma.client.product.findMany({
        where, include: { compatible: true }, skip, take: limit, orderBy: { createdAt: 'desc' },
      }),
      this.prisma.client.product.count({ where }),
    ])

    return { items: items.map(toDomain), total, page, limit }
  }

  async findLowStock(threshold: number): Promise<Product[]> {
    const items = await this.prisma.client.product.findMany({
      where: { stock: { lte: threshold }, isActive: true, deletedAt: null },
      include: { compatible: true },
      orderBy: { stock: 'asc' },
    })
    return items.map(toDomain)
  }

  async save(data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product> {
    try {
      const p = await this.prisma.client.product.create({
        data: {
          name: data.name, slug: data.slug, description: data.description,
          price: data.price, compareAtPrice: data.compareAtPrice ?? null,
          stock: data.stock, storeRecommendations: data.storeRecommendations ?? 0, sku: data.sku,
          images: data.images, isActive: data.isActive, categoryId: data.categoryId,
          weightKg: data.weightKg ?? null, heightCm: data.heightCm ?? null,
          widthCm: data.widthCm ?? null, lengthCm: data.lengthCm ?? null,
          compatible: data.compatible
            ? { create: data.compatible.map(({ id: _id, ...c }) => c) }
            : undefined,
          priceHistory: {
            create: { price: data.price, compareAtPrice: data.compareAtPrice ?? null, source: 'ADMIN_CREATE' },
          },
        },
        include: { compatible: true },
      })
      return toDomain(p)
    } catch (e) {
      throwFriendlyConflict(e)
    }
  }

  async update(id: string, data: Partial<Product>): Promise<Product> {
    try {
      const pricingTouched = data.price !== undefined || data.compareAtPrice !== undefined
      const before = pricingTouched
        ? await this.prisma.client.product.findUnique({
            where: { id }, select: { price: true, compareAtPrice: true },
          })
        : null

      const p = await this.prisma.client.product.update({
        where: { id },
        data: {
          ...(data.name        !== undefined && { name:        data.name }),
          ...(data.slug        !== undefined && { slug:        data.slug }),
          ...(data.description !== undefined && { description: data.description }),
          ...(data.price       !== undefined && { price:       data.price }),
          ...(data.compareAtPrice !== undefined && { compareAtPrice: data.compareAtPrice }),
          ...(data.stock       !== undefined && { stock:       data.stock }),
          ...(data.storeRecommendations !== undefined && { storeRecommendations: data.storeRecommendations }),
          ...(data.sku         !== undefined && { sku:         data.sku }),
          ...(data.images      !== undefined && { images:      data.images }),
          ...(data.isActive    !== undefined && { isActive:    data.isActive }),
          ...(data.weightKg    !== undefined && { weightKg:    data.weightKg }),
          ...(data.heightCm    !== undefined && { heightCm:    data.heightCm }),
          ...(data.widthCm     !== undefined && { widthCm:     data.widthCm }),
          ...(data.lengthCm    !== undefined && { lengthCm:    data.lengthCm }),
          ...(data.categoryId  !== undefined && { categoryId:  data.categoryId }),
        },
        include: { compatible: true },
      })

      if (before && (before.price !== p.price || before.compareAtPrice !== p.compareAtPrice)) {
        await this.prisma.client.productPriceHistory.create({
          data: { productId: id, price: p.price, compareAtPrice: p.compareAtPrice, source: 'ADMIN_UPDATE' },
        })
      }
      return toDomain(p)
    } catch (e) {
      throwFriendlyConflict(e)
    }
  }

  async updateStock(id: string, newStock: number): Promise<void> {
    await this.prisma.client.product.update({ where: { id }, data: { stock: newStock } })
  }

  async decrementStock(id: string, by: number): Promise<void> {
    await this.prisma.client.product.update({ where: { id }, data: { stock: { decrement: by } } })
  }

  async softDelete(id: string): Promise<void> {
    await this.prisma.client.product.update({ where: { id }, data: { deletedAt: new Date() } })
  }

  async restore(id: string): Promise<void> {
    await this.prisma.client.product.update({ where: { id }, data: { deletedAt: null } })
  }

  async findDeleted(): Promise<Product[]> {
    const items = await this.prisma.client.product.findMany({
      where: { deletedAt: { not: null } },
      include: { compatible: true },
      orderBy: { deletedAt: 'desc' },
    })
    return items.map(toDomain)
  }

  async createDuplicate(sourceId: string, identity: DuplicateIdentity): Promise<Product | 'CONFLICT' | null> {
    const src = await this.prisma.client.product.findFirst({
      where: { id: sourceId, deletedAt: null },
      include: {
        compatible: true,
        fitments: true,
        oemReferences: true,
        crossSells: true,
        structuredDescription: { include: { benefits: true, compatibility: true } },
      },
    })
    if (!src) return null

    const desc = src.structuredDescription
    try {
      // Un solo create anidado: el producto y todas sus relaciones se escriben juntos o no
      // se escribe nada. La unicidad de slug/sku la valida la BD (incluye la papelera).
      const p = await this.prisma.client.product.create({
        data: {
          name: identity.name, slug: identity.slug, sku: identity.sku,
          description: src.description,
          price: src.price, compareAtPrice: src.compareAtPrice,
          // La copia nace oculta, sin stock y sin prueba social: ventas y recomendaciones
          // pertenecen al producto original.
          stock: 0, isActive: false, soldCount: 0, storeRecommendations: 0,
          images: src.images, categoryId: src.categoryId,
          weightKg: src.weightKg, heightCm: src.heightCm,
          widthCm: src.widthCm, lengthCm: src.lengthCm,
          mpn: src.mpn, partBrand: src.partBrand, partType: src.partType,
          warrantyMonths: src.warrantyMonths,
          compatible: { create: src.compatible.map(({ brand, model, year }) => ({ brand, model, year })) },
          // Sin verificar: una variante suele ser para otra moto, y un fitment verificado
          // equivocado se publicaría en la ficha y en los hubs de modelo.
          fitments: {
            create: src.fitments.map(({ modelId, position, yearFrom, yearTo, notes, source }) => ({
              modelId, position, yearFrom, yearTo, notes, source, verified: false,
            })),
          },
          oemReferences: {
            create: src.oemReferences.map(({ reference, normalized, manufacturer }) => ({ reference, normalized, manufacturer })),
          },
          crossSells: {
            create: src.crossSells.map(({ relatedId, reason, order }) => ({ relatedId, reason, order })),
          },
          priceHistory: {
            create: { price: src.price, compareAtPrice: src.compareAtPrice, source: 'ADMIN_CREATE' },
          },
          ...(desc && {
            structuredDescription: {
              create: {
                generalDescription: desc.generalDescription,
                benefits: { create: desc.benefits.map(({ title, body, order }) => ({ title, body, order })) },
                compatibility: { create: desc.compatibility.map(({ body, order }) => ({ body, order })) },
              },
            },
          }),
        },
        include: { compatible: true },
      })
      return toDomain(p)
    } catch (e) {
      if (isUniqueConstraintError(e)) return 'CONFLICT'
      throw e
    }
  }
}
