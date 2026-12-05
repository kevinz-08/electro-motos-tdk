import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@h2r/database', () => ({
  prisma: { client: {} },
  PrismaClient: vi.fn(),
}))

import { HttpException } from '@nestjs/common'
import { PrismaProductRepository } from '../infrastructure/repositories/PrismaProductRepository'
import { AdminProductsController } from '../admin/admin-products.controller'

const source = {
  id: 'p1', name: 'Pastillas', slug: 'pastillas', sku: 'FRE-1', description: 'desc',
  price: 5_000_000, compareAtPrice: 6_000_000, stock: 9, soldCount: 40, storeRecommendations: 12,
  images: ['a.jpg', 'b.jpg'], isActive: true, categoryId: 'c1', deletedAt: null,
  weightKg: 0.5, heightCm: 5, widthCm: 10, lengthCm: 15,
  mpn: 'MPN-1', partBrand: 'Brembo', partType: 'HOMOLOGADO', warrantyMonths: 3,
  createdAt: new Date(), updatedAt: new Date(),
  compatible: [{ id: 'mc1', productId: 'p1', brand: 'Bajaj', model: 'NS200', year: 2020 }],
  fitments: [{
    id: 'f1', productId: 'p1', modelId: 'm1', position: 'DELANTERA', yearFrom: 2018, yearTo: 2024,
    notes: null, source: 'Manual pág. 42', verified: true, verifiedAt: new Date(), verifiedBy: 'admin',
  }],
  oemReferences: [{ id: 'o1', productId: 'p1', reference: '5VL-F5121-00', normalized: '5VLF512100', manufacturer: 'Yamaha' }],
  crossSells: [{ id: 'x1', productId: 'p1', relatedId: 'p9', reason: 'Se cambia junto', order: 0 }],
  structuredDescription: {
    generalDescription: 'General',
    benefits: [{ id: 'b1', title: 'T', body: 'B', order: 0 }],
    compatibility: [{ id: 'cc1', body: 'NS200', order: 0 }],
  },
}

describe('PrismaProductRepository.createDuplicate', () => {
  const prisma = { client: { product: { findFirst: vi.fn(), create: vi.fn() } } }
  let repo: PrismaProductRepository
  const identity = { name: 'Pastillas (Copia)', slug: 'pastillas-copia', sku: 'FRE-1-COPIA' }

  beforeEach(() => {
    vi.resetAllMocks()
    repo = new PrismaProductRepository(prisma as never)
  })

  it('null si el origen no existe o está en la papelera', async () => {
    prisma.client.product.findFirst.mockResolvedValue(null)
    expect(await repo.createDuplicate('p1', identity)).toBeNull()
    expect(prisma.client.product.findFirst.mock.calls[0][0].where).toEqual({ id: 'p1', deletedAt: null })
  })

  it('copia todo y deja la copia oculta, sin stock, sin prueba social y con fitments sin verificar', async () => {
    prisma.client.product.findFirst.mockResolvedValue(source)
    prisma.client.product.create.mockImplementation(async ({ data }) => ({
      ...source, ...data, id: 'p2', compatible: [], deletedAt: null,
    }))

    const copy = await repo.createDuplicate('p1', identity)
    const data = prisma.client.product.create.mock.calls[0][0].data

    expect(copy).toMatchObject({ id: 'p2', name: identity.name, isActive: false, stock: 0 })
    expect(data).toMatchObject({
      ...identity, stock: 0, isActive: false, soldCount: 0, storeRecommendations: 0,
      images: ['a.jpg', 'b.jpg'], mpn: 'MPN-1', partBrand: 'Brembo', partType: 'HOMOLOGADO', warrantyMonths: 3,
    })
    expect(data.fitments.create).toEqual([{
      modelId: 'm1', position: 'DELANTERA', yearFrom: 2018, yearTo: 2024, notes: null, source: 'Manual pág. 42', verified: false,
    }])
    expect(data.oemReferences.create).toEqual([{ reference: '5VL-F5121-00', normalized: '5VLF512100', manufacturer: 'Yamaha' }])
    expect(data.crossSells.create).toEqual([{ relatedId: 'p9', reason: 'Se cambia junto', order: 0 }])
    expect(data.structuredDescription.create.benefits.create).toEqual([{ title: 'T', body: 'B', order: 0 }])
    expect(data.priceHistory.create).toMatchObject({ price: 5_000_000, source: 'ADMIN_CREATE' })
  })

  it("'CONFLICT' si el slug o el SKU ya existen", async () => {
    prisma.client.product.findFirst.mockResolvedValue(source)
    prisma.client.product.create.mockRejectedValue({ code: 'P2002', meta: { target: ['sku'] } })
    expect(await repo.createDuplicate('p1', identity)).toBe('CONFLICT')
  })
})

describe('AdminProductsController.duplicate', () => {
  const productRepo = { findById: vi.fn(), createDuplicate: vi.fn() }
  let controller: AdminProductsController

  beforeEach(() => {
    vi.resetAllMocks()
    controller = new AdminProductsController(
      productRepo as never, {} as never, {} as never, {} as never, {} as never, {} as never,
    )
  })

  it('devuelve id y nombre de la copia', async () => {
    productRepo.findById.mockResolvedValue({ ...source, deletedAt: null })
    productRepo.createDuplicate.mockResolvedValue({ ...source, id: 'p2', name: 'Pastillas (Copia)' })
    expect(await controller.duplicate('p1')).toEqual({ id: 'p2', name: 'Pastillas (Copia)' })
  })

  it('404 si el producto no existe', async () => {
    productRepo.findById.mockResolvedValue(null)
    await expect(controller.duplicate('nope')).rejects.toBeInstanceOf(HttpException)
    await expect(controller.duplicate('nope')).rejects.toMatchObject({ status: 404 })
  })
})
