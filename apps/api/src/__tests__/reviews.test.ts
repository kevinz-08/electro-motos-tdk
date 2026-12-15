import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@h2r/database', () => ({
  prisma: { client: {} },
  PrismaClient: vi.fn(),
}))

import { AppError } from '@h2r/domain'
import { ForbiddenException } from '@nestjs/common'
import { ReviewsController } from '../reviews/reviews.controller'
import { TurnstileService } from '../infrastructure/services/TurnstileService'
import { ReviewImageStorageService } from '../infrastructure/services/ReviewImageStorageService'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])

const dto = { productId: 'p1', rating: 5, name: 'Carlos Pérez', email: 'carlos@mail.com', comment: 'Excelente, llegó rápido' }

describe('ReviewsController', () => {
  const reviewRepo = {
    findReviewableProductSlug: vi.fn(),
    existsForEmail: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  }
  const imageStorage = { upload: vi.fn(), delete: vi.fn() }
  const turnstile = { verify: vi.fn() }
  const storefrontCache = { revalidateTags: vi.fn() }
  const prisma = { client: { productReview: { findMany: vi.fn(), count: vi.fn() } } }
  let controller: ReviewsController

  beforeEach(() => {
    vi.resetAllMocks()
    turnstile.verify.mockResolvedValue(true)
    reviewRepo.findReviewableProductSlug.mockResolvedValue('pastillas')
    reviewRepo.existsForEmail.mockResolvedValue(false)
    reviewRepo.create.mockImplementation(async (input) => ({ id: 'r1', createdAt: new Date(), ...input }))
    imageStorage.upload.mockResolvedValue({ url: 'https://cdn/r.jpg', publicId: 'h2r-online-store/reviews/r' })
    controller = new ReviewsController(
      reviewRepo as never, prisma as never, imageStorage as never, turnstile as never, storefrontCache as never, {} as never,
    )
  })

  it('publica la reseña al instante, sin devolver el correo, y revalida la ficha', async () => {
    const out = await controller.submit(dto, undefined, '1.1.1.1')
    expect(out).toMatchObject({ id: 'r1', rating: 5, authorName: 'Carlos P.' })
    expect(out).not.toHaveProperty('email')
    expect(storefrontCache.revalidateTags).toHaveBeenCalledWith(['reviews', 'home', 'product:pastillas'])
  })

  it('sube la imagen adjunta', async () => {
    await controller.submit(dto, { buffer: JPEG, size: JPEG.length }, '1.1.1.1')
    expect(imageStorage.upload).toHaveBeenCalled()
    expect(reviewRepo.create).toHaveBeenCalledWith(expect.objectContaining({ imageUrl: 'https://cdn/r.jpg' }))
  })

  it('campo trampa con texto: responde ok sin guardar nada', async () => {
    expect(await controller.submit({ ...dto, website: 'http://spam' }, undefined, '1.1.1.1')).toEqual({ ok: true })
    expect(reviewRepo.create).not.toHaveBeenCalled()
    expect(turnstile.verify).not.toHaveBeenCalled()
  })

  it('Turnstile inválido: 403 y no guarda', async () => {
    turnstile.verify.mockResolvedValue(false)
    await expect(controller.submit({ ...dto, turnstileToken: 'x' }, undefined, '1.1.1.1')).rejects.toBeInstanceOf(ForbiddenException)
    expect(reviewRepo.create).not.toHaveBeenCalled()
  })

  it('un error de dominio se propaga como AppError (lo traduce el filtro global)', async () => {
    reviewRepo.existsForEmail.mockResolvedValue(true)
    await expect(controller.submit(dto, undefined, '1.1.1.1')).rejects.toBeInstanceOf(AppError)
  })

  it('admin list: filtra por estrellas y producto, pagina de a 50', async () => {
    prisma.client.productReview.findMany.mockResolvedValue([])
    prisma.client.productReview.count.mockResolvedValue(0)
    const out = await controller.list('pastillas', '4', '2')
    const args = prisma.client.productReview.findMany.mock.calls[0][0]
    expect(args.where).toEqual({ email: { not: '' }, rating: 4, product: { name: { contains: 'pastillas', mode: 'insensitive' } } })
    expect(args.skip).toBe(50)
    expect(out).toMatchObject({ total: 0, page: 2, pageSize: 50 })
  })

  it('admin delete: borra, limpia la imagen y revalida', async () => {
    reviewRepo.delete.mockResolvedValue({ imagePublicId: 'h2r-online-store/reviews/r', productSlug: 'pastillas' })
    imageStorage.delete.mockResolvedValue(undefined)
    expect(await controller.remove('r1')).toEqual({ success: true })
    expect(imageStorage.delete).toHaveBeenCalledWith('h2r-online-store/reviews/r')
    expect(storefrontCache.revalidateTags).toHaveBeenCalledWith(['reviews', 'home', 'product:pastillas'])
  })

  it('admin delete: 404 si no existe', async () => {
    reviewRepo.delete.mockResolvedValue(null)
    await expect(controller.remove('nope')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})

describe('TurnstileService', () => {
  const original = process.env['TURNSTILE_SECRET_KEY']
  afterEach(() => {
    vi.unstubAllGlobals()
    if (original === undefined) delete process.env['TURNSTILE_SECRET_KEY']
    else process.env['TURNSTILE_SECRET_KEY'] = original
  })

  it('sin clave secreta no exige token', async () => {
    delete process.env['TURNSTILE_SECRET_KEY']
    expect(await new TurnstileService().verify(undefined)).toBe(true)
  })

  it('con clave: sin token rechaza; con token consulta a Cloudflare', async () => {
    process.env['TURNSTILE_SECRET_KEY'] = 'secret'
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
    vi.stubGlobal('fetch', fetchMock)
    const service = new TurnstileService()
    expect(await service.verify(undefined)).toBe(false)
    expect(await service.verify('token', '1.1.1.1')).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith('https://challenges.cloudflare.com/turnstile/v0/siteverify', expect.anything())
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: false }) })
    expect(await service.verify('malo')).toBe(false)
    fetchMock.mockRejectedValue(new Error('red'))
    expect(await service.verify('token')).toBe(false)
  })
})

describe('ReviewImageStorageService', () => {
  it('nunca borra imágenes fuera de la carpeta de reseñas', async () => {
    const cloudinary = { uploadReviewImage: vi.fn(), deleteImage: vi.fn() }
    const storage = new ReviewImageStorageService(cloudinary as never)
    await storage.delete('h2r-online-store/products/abc')
    expect(cloudinary.deleteImage).not.toHaveBeenCalled()
    await storage.delete('h2r-online-store/reviews/abc')
    expect(cloudinary.deleteImage).toHaveBeenCalledWith('h2r-online-store/reviews/abc')
  })

  it('sube a Cloudinary y devuelve url segura y publicId', async () => {
    const cloudinary = { uploadReviewImage: vi.fn().mockResolvedValue({ secureUrl: 'https://cdn/x', publicId: 'h2r-online-store/reviews/x' }), deleteImage: vi.fn() }
    const out = await new ReviewImageStorageService(cloudinary as never).upload({ data: new Uint8Array(JPEG), size: 12 }, 'p1')
    expect(out).toEqual({ url: 'https://cdn/x', publicId: 'h2r-online-store/reviews/x' })
  })
})
