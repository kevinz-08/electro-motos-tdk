import { describe, it, expect, vi } from 'vitest'
import {
  summarizeReviews,
  publicAuthorName,
  isValidReviewEmail,
  detectReviewImageType,
  REVIEW_IMAGE_MAX_BYTES,
} from '@/domain/entities/ProductReview'
import { SubmitProductReview } from '@/domain/use-cases/reviews/SubmitProductReview'
import { DeleteProductReview } from '@/domain/use-cases/reviews/DeleteProductReview'
import type { IReviewImageStorage, IReviewRepository } from '@/domain/repositories/IReviewRepository'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0])

describe('summarizeReviews', () => {
  it('null sin reseñas', () => {
    expect(summarizeReviews([])).toBeNull()
  })

  it('promedio, cantidad, % de 4–5 estrellas y distribución', () => {
    expect(summarizeReviews([{ rating: 5 }, { rating: 4 }, { rating: 2 }])).toEqual({
      average: 3.7,
      count: 3,
      recommendPercent: 67,
      distribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 1 },
    })
  })
})

describe('publicAuthorName', () => {
  it('primer nombre + inicial del apellido', () => {
    expect(publicAuthorName('carlos andrés pérez')).toBe('Carlos P.')
    expect(publicAuthorName('Laura')).toBe('Laura')
    expect(publicAuthorName('   ')).toBe('Cliente')
  })
})

describe('isValidReviewEmail / detectReviewImageType', () => {
  it('valida correos', () => {
    expect(isValidReviewEmail('a@b.co')).toBe(true)
    expect(isValidReviewEmail('sin-arroba')).toBe(false)
    expect(isValidReviewEmail(`${'a'.repeat(250)}@b.co`)).toBe(false)
  })

  it('detecta el tipo por la firma de bytes', () => {
    expect(detectReviewImageType(JPEG)).toBe('image/jpeg')
    expect(detectReviewImageType(PNG)).toBe('image/png')
    expect(detectReviewImageType(WEBP)).toBe('image/webp')
    expect(detectReviewImageType(GIF)).toBeNull()
    expect(detectReviewImageType(new Uint8Array([0xff]))).toBeNull()
  })
})

function makeRepo(opts: { slug?: string | null; exists?: boolean; create?: unknown } = {}) {
  return {
    findReviewableProductSlug: vi.fn().mockResolvedValue(opts.slug === undefined ? 'pastillas' : opts.slug),
    existsForEmail: vi.fn().mockResolvedValue(opts.exists ?? false),
    create: vi.fn().mockImplementation(async (input) =>
      opts.create !== undefined ? opts.create : { id: 'r1', createdAt: new Date(), ...input }),
    delete: vi.fn(),
  }
}

function makeStorage() {
  return {
    upload: vi.fn().mockResolvedValue({ url: 'https://cdn/r.jpg', publicId: 'h2r-online-store/reviews/r' }),
    delete: vi.fn().mockResolvedValue(undefined),
  }
}

const base = { productId: 'p1', rating: 5, name: 'carlos pérez', email: ' Carlos@Mail.COM ', comment: '  Muy buen producto, llegó rápido  ' }

describe('SubmitProductReview', () => {
  it('publica la reseña con nombre público, correo normalizado y sin imagen', async () => {
    const repo = makeRepo()
    const storage = makeStorage()
    const r = await new SubmitProductReview(repo as unknown as IReviewRepository, storage).execute(base)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value.productSlug).toBe('pastillas')
    expect(repo.create).toHaveBeenCalledWith({
      productId: 'p1', rating: 5, authorName: 'Carlos P.', email: 'carlos@mail.com',
      comment: 'Muy buen producto, llegó rápido', imageUrl: null, imagePublicId: null,
    })
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('sube la imagen y guarda url + publicId', async () => {
    const repo = makeRepo()
    const storage = makeStorage()
    await new SubmitProductReview(repo as unknown as IReviewRepository, storage).execute({ ...base, image: { data: JPEG, size: 1000 } })
    expect(storage.upload).toHaveBeenCalledWith({ data: JPEG, size: 1000 }, 'p1')
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ imageUrl: 'https://cdn/r.jpg', imagePublicId: 'h2r-online-store/reviews/r' }))
  })

  it.each([
    [{ rating: 0 }], [{ rating: 6 }], [{ rating: 4.5 }],
    [{ name: 'a' }], [{ name: 'x'.repeat(61) }],
    [{ email: 'no-es-correo' }],
    [{ comment: 'corto' }], [{ comment: 'x'.repeat(501) }],
  ])('rechaza datos inválidos %o', async (override) => {
    const repo = makeRepo()
    const r = await new SubmitProductReview(repo as unknown as IReviewRepository, makeStorage()).execute({ ...base, ...override })
    expect(!r.ok && r.error.code).toBe('VALIDATION_ERROR')
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('rechaza imágenes que no son JPG/PNG/WEBP o que pesan más de 5 MB, sin subirlas', async () => {
    const storage = makeStorage()
    const uc = new SubmitProductReview(makeRepo() as unknown as IReviewRepository, storage)
    expect((await uc.execute({ ...base, image: { data: GIF, size: 10 } })).ok).toBe(false)
    expect((await uc.execute({ ...base, image: { data: PNG, size: REVIEW_IMAGE_MAX_BYTES + 1 } })).ok).toBe(false)
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('NOT_FOUND si el producto no se puede reseñar', async () => {
    const r = await new SubmitProductReview(makeRepo({ slug: null }) as unknown as IReviewRepository, makeStorage()).execute(base)
    expect(!r.ok && r.error.code).toBe('NOT_FOUND')
  })

  it('una reseña por correo y producto', async () => {
    const storage = makeStorage()
    const r = await new SubmitProductReview(makeRepo({ exists: true }) as unknown as IReviewRepository, storage)
      .execute({ ...base, image: { data: JPEG, size: 10 } })
    expect(!r.ok && r.error.message).toMatch(/Ya dejaste una reseña/)
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('si pierde la carrera del correo, borra la imagen subida', async () => {
    const storage = makeStorage()
    const r = await new SubmitProductReview(makeRepo({ create: 'DUPLICATE' }) as unknown as IReviewRepository, storage)
      .execute({ ...base, image: { data: WEBP, size: 10 } })
    expect(!r.ok && r.error.code).toBe('VALIDATION_ERROR')
    expect(storage.delete).toHaveBeenCalledWith('h2r-online-store/reviews/r')
  })

  it('si la BD falla, borra la imagen subida y devuelve INTERNAL_ERROR', async () => {
    const repo = makeRepo()
    repo.create.mockRejectedValue(new Error('db'))
    const storage = makeStorage()
    const r = await new SubmitProductReview(repo as unknown as IReviewRepository, storage).execute({ ...base, image: { data: JPEG, size: 10 } })
    expect(!r.ok && r.error.code).toBe('INTERNAL_ERROR')
    expect(storage.delete).toHaveBeenCalled()
  })
})

describe('DeleteProductReview', () => {
  it('borra la reseña y su imagen', async () => {
    const repo = makeRepo()
    repo.delete.mockResolvedValue({ imagePublicId: 'h2r-online-store/reviews/r', productSlug: 'pastillas' })
    const storage = makeStorage()
    const r = await new DeleteProductReview(repo as unknown as IReviewRepository, storage as IReviewImageStorage).execute('r1')
    expect(r).toEqual({ ok: true, value: { productSlug: 'pastillas' } })
    expect(storage.delete).toHaveBeenCalledWith('h2r-online-store/reviews/r')
  })

  it('NOT_FOUND si no existe; un fallo de Cloudinary no impide el borrado', async () => {
    const repo = makeRepo()
    repo.delete.mockResolvedValueOnce(null)
    const storage = makeStorage()
    expect((await new DeleteProductReview(repo as unknown as IReviewRepository, storage).execute('x')).ok).toBe(false)
    repo.delete.mockResolvedValueOnce({ imagePublicId: 'p', productSlug: 's' })
    storage.delete.mockRejectedValue(new Error('cdn'))
    expect((await new DeleteProductReview(repo as unknown as IReviewRepository, storage).execute('r1')).ok).toBe(true)
  })

  it('INTERNAL_ERROR si la BD falla', async () => {
    const repo = makeRepo()
    repo.delete.mockRejectedValue(new Error('db'))
    const r = await new DeleteProductReview(repo as unknown as IReviewRepository, makeStorage()).execute('r1')
    expect(!r.ok && r.error.code).toBe('INTERNAL_ERROR')
  })
})
