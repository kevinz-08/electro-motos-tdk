import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@h2r/database', () => ({
  prisma: { client: {} },
  PrismaClient: vi.fn(),
}))

import { ForbiddenException } from '@nestjs/common'
import { ReviewsController } from '../reviews/reviews.controller'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
const dto = { kitId: 'k1', rating: 5, name: 'Carlos Pérez', email: 'carlos@mail.com', comment: 'El combo llegó completo, excelente' }

describe('ReviewsController — reseñas de kits y combos', () => {
  const kitReviewRepo = {
    findReviewableKitSlug: vi.fn(),
    existsForEmail: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  }
  const imageStorage = { upload: vi.fn(), delete: vi.fn() }
  const turnstile = { verify: vi.fn() }
  const storefrontCache = { revalidateTags: vi.fn() }
  const prisma = { client: { kitReview: { findMany: vi.fn(), count: vi.fn() } } }
  let controller: ReviewsController

  beforeEach(() => {
    vi.resetAllMocks()
    turnstile.verify.mockResolvedValue(true)
    kitReviewRepo.findReviewableKitSlug.mockResolvedValue('combo-ns200')
    kitReviewRepo.existsForEmail.mockResolvedValue(false)
    kitReviewRepo.create.mockImplementation(async (input) => ({ id: 'kr1', createdAt: new Date(), ...input }))
    imageStorage.delete.mockResolvedValue(undefined)
    imageStorage.upload.mockResolvedValue({ url: 'https://cdn/r.jpg', publicId: 'h2r-online-store/reviews/r' })
    controller = new ReviewsController(
      {} as never, prisma as never, imageStorage as never, turnstile as never, storefrontCache as never, kitReviewRepo as never,
    )
  })

  it('publica la reseña del kit sin devolver el correo y revalida reseñas y kits', async () => {
    const out = await controller.submitKit(dto, undefined, '1.1.1.1')
    expect(out).toMatchObject({ id: 'kr1', rating: 5, authorName: 'Carlos P.' })
    expect(out).not.toHaveProperty('email')
    expect(storefrontCache.revalidateTags).toHaveBeenCalledWith(['reviews', 'kits'])
  })

  it('sube la imagen adjunta', async () => {
    await controller.submitKit(dto, { buffer: JPEG, size: JPEG.length }, '1.1.1.1')
    expect(imageStorage.upload).toHaveBeenCalled()
    expect(kitReviewRepo.create).toHaveBeenCalledWith(expect.objectContaining({ kitId: 'k1', imageUrl: 'https://cdn/r.jpg' }))
  })

  it('campo trampa con texto: responde ok sin guardar', async () => {
    expect(await controller.submitKit({ ...dto, website: 'http://spam' }, undefined, '1.1.1.1')).toEqual({ ok: true })
    expect(kitReviewRepo.create).not.toHaveBeenCalled()
    expect(turnstile.verify).not.toHaveBeenCalled()
  })

  it('Turnstile inválido: 403 y no guarda', async () => {
    turnstile.verify.mockResolvedValue(false)
    await expect(controller.submitKit({ ...dto, turnstileToken: 'x' }, undefined, '1.1.1.1')).rejects.toBeInstanceOf(ForbiddenException)
    expect(kitReviewRepo.create).not.toHaveBeenCalled()
  })

  it('un kit inexistente se propaga como NOT_FOUND', async () => {
    kitReviewRepo.findReviewableKitSlug.mockResolvedValue(null)
    await expect(controller.submitKit(dto, undefined, '1.1.1.1')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('el admin borra la reseña y se revalida', async () => {
    kitReviewRepo.delete.mockResolvedValue({ imagePublicId: 'h2r-online-store/reviews/r', kitSlug: 'combo-ns200' })
    expect(await controller.removeKit('kr1')).toEqual({ success: true })
    expect(imageStorage.delete).toHaveBeenCalledWith('h2r-online-store/reviews/r')
    expect(storefrontCache.revalidateTags).toHaveBeenCalledWith(['reviews', 'kits'])
  })

  it('el admin lista con filtros por kit y estrellas', async () => {
    prisma.client.kitReview.findMany.mockResolvedValue([])
    prisma.client.kitReview.count.mockResolvedValue(0)
    const out = await controller.listKit('ns200', '4', '2')
    expect(out).toMatchObject({ items: [], total: 0, page: 2 })
    expect(prisma.client.kitReview.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { rating: 4, kit: { name: { contains: 'ns200', mode: 'insensitive' } } },
      skip: 50,
    }))
  })
})
