import { describe, it, expect, vi } from 'vitest'
import { SubmitKitReview } from '@/domain/use-cases/reviews/SubmitKitReview'
import { DeleteKitReview } from '@/domain/use-cases/reviews/DeleteKitReview'
import { validateReviewFields } from '@/domain/use-cases/reviews/reviewValidation'
import { REVIEW_IMAGE_MAX_BYTES } from '@/domain/entities/ProductReview'
import type { IKitReviewRepository, KitReview } from '@/domain/repositories/IKitReviewRepository'
import type { IReviewImageStorage } from '@/domain/repositories/IReviewRepository'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0])

const valid = {
  kitId: 'k1',
  rating: 5,
  name: 'carlos andrés pérez',
  email: '  Carlos@Mail.com ',
  comment: 'El combo llegó completo y la moto quedó perfecta.',
}

function makeRepo(opts: { slug?: string | null; exists?: boolean; create?: KitReview | 'DUPLICATE' } = {}) {
  const created: KitReview = {
    id: 'r1', kitId: 'k1', rating: 5, authorName: 'Carlos P.', email: 'carlos@mail.com',
    comment: valid.comment, imageUrl: null, imagePublicId: null, createdAt: new Date('2026-12-01'),
  }
  return {
    findReviewableKitSlug: vi.fn().mockResolvedValue(opts.slug === undefined ? 'combo-ns200' : opts.slug),
    existsForEmail: vi.fn().mockResolvedValue(opts.exists ?? false),
    create: vi.fn().mockResolvedValue(opts.create ?? created),
    delete: vi.fn(),
  } as unknown as IKitReviewRepository
}

function makeStorage() {
  return {
    upload: vi.fn().mockResolvedValue({ url: 'https://img/x.jpg', publicId: 'reviews/x' }),
    delete: vi.fn().mockResolvedValue(undefined),
  } as unknown as IReviewImageStorage
}

describe('validateReviewFields', () => {
  it('normaliza nombre y correo', () => {
    const r = validateReviewFields({ rating: 4, name: '  Ana   María ', email: ' A@B.co ', comment: 'Muy buen producto, gracias.' })
    expect(r.ok && r.value).toEqual({ name: 'Ana María', email: 'a@b.co', comment: 'Muy buen producto, gracias.' })
  })

  it.each([
    [{ rating: 0 }, 'calificación'],
    [{ rating: 4.5 }, 'calificación'],
    [{ name: 'A' }, 'nombre'],
    [{ email: 'sin-arroba' }, 'correo'],
    [{ comment: 'corto' }, 'reseña'],
  ])('rechaza datos inválidos %j', (override, text) => {
    const r = validateReviewFields({ rating: 5, name: 'Ana', email: 'a@b.co', comment: 'Un comentario válido.', ...override })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.message.toLowerCase()).toContain(text)
  })

  it('rechaza imágenes grandes o de tipo no permitido', () => {
    const base = { rating: 5, name: 'Ana', email: 'a@b.co', comment: 'Un comentario válido.' }
    expect(validateReviewFields({ ...base, image: { data: JPEG, size: REVIEW_IMAGE_MAX_BYTES + 1 } }).ok).toBe(false)
    expect(validateReviewFields({ ...base, image: { data: GIF, size: 10 } }).ok).toBe(false)
    expect(validateReviewFields({ ...base, image: { data: JPEG, size: 10 } }).ok).toBe(true)
  })
})

describe('SubmitKitReview', () => {
  it('publica la reseña con el nombre abreviado y el correo en minúsculas', async () => {
    const repo = makeRepo()
    const r = await new SubmitKitReview(repo, makeStorage()).execute(valid)
    expect(r.ok).toBe(true)
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      kitId: 'k1', authorName: 'Carlos P.', email: 'carlos@mail.com', imageUrl: null,
    }))
    if (r.ok) expect(r.value.kitSlug).toBe('combo-ns200')
  })

  it('NOT_FOUND si el kit no existe o está inactivo', async () => {
    const r = await new SubmitKitReview(makeRepo({ slug: null }), makeStorage()).execute(valid)
    expect(!r.ok && r.error.code).toBe('NOT_FOUND')
  })

  it('una reseña por correo y kit', async () => {
    const storage = makeStorage()
    const r = await new SubmitKitReview(makeRepo({ exists: true }), storage).execute({ ...valid, image: { data: JPEG, size: 10 } })
    expect(!r.ok && r.error.code).toBe('VALIDATION_ERROR')
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('sube la foto con el id del kit y la borra si la BD detecta un duplicado', async () => {
    const storage = makeStorage()
    const r = await new SubmitKitReview(makeRepo({ create: 'DUPLICATE' }), storage).execute({ ...valid, image: { data: JPEG, size: 10 } })
    expect(storage.upload).toHaveBeenCalledWith(expect.anything(), 'k1')
    expect(storage.delete).toHaveBeenCalledWith('reviews/x')
    expect(r.ok).toBe(false)
  })

  it('borra la foto y devuelve INTERNAL_ERROR si el guardado falla', async () => {
    const repo = makeRepo()
    vi.mocked(repo.create).mockRejectedValue(new Error('db'))
    const storage = makeStorage()
    const r = await new SubmitKitReview(repo, storage).execute({ ...valid, image: { data: JPEG, size: 10 } })
    expect(storage.delete).toHaveBeenCalledWith('reviews/x')
    expect(!r.ok && r.error.code).toBe('INTERNAL_ERROR')
  })

  it('con datos inválidos no consulta el repositorio', async () => {
    const repo = makeRepo()
    const r = await new SubmitKitReview(repo, makeStorage()).execute({ ...valid, rating: 9 })
    expect(r.ok).toBe(false)
    expect(repo.findReviewableKitSlug).not.toHaveBeenCalled()
  })
})

describe('DeleteKitReview', () => {
  it('borra la reseña y su foto, y devuelve el slug del kit', async () => {
    const repo = makeRepo()
    vi.mocked(repo.delete).mockResolvedValue({ imagePublicId: 'reviews/x', kitSlug: 'combo-ns200' })
    const storage = makeStorage()
    const r = await new DeleteKitReview(repo, storage).execute('r1')
    expect(storage.delete).toHaveBeenCalledWith('reviews/x')
    expect(r.ok && r.value.kitSlug).toBe('combo-ns200')
  })

  it('NOT_FOUND si no existe', async () => {
    const repo = makeRepo()
    vi.mocked(repo.delete).mockResolvedValue(null)
    const r = await new DeleteKitReview(repo, makeStorage()).execute('nope')
    expect(!r.ok && r.error.code).toBe('NOT_FOUND')
  })

  it('un fallo al borrar la foto no bloquea', async () => {
    const repo = makeRepo()
    vi.mocked(repo.delete).mockResolvedValue({ imagePublicId: 'reviews/x', kitSlug: 's' })
    const storage = makeStorage()
    vi.mocked(storage.delete).mockRejectedValue(new Error('cloudinary'))
    const r = await new DeleteKitReview(repo, storage).execute('r1')
    expect(r.ok).toBe(true)
  })
})
