import { describe, it, expect, vi, beforeEach } from 'vitest'

const uploadStream = vi.fn()
vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    url: vi.fn((publicId: string) => `https://res.cloudinary.com/demo/image/upload/${publicId}`),
    uploader: { upload_stream: (...args: unknown[]) => uploadStream(...args), destroy: vi.fn() },
  },
}))

import { CloudinaryService } from '../infrastructure/services/CloudinaryService'

/** Simula upload_stream: responde de inmediato y deja ver las opciones con que se llamó. */
function mockUpload() {
  uploadStream.mockImplementation((_opts: unknown, cb: (e: unknown, r: unknown) => void) => ({
    end: () => cb(null, { public_id: 'h2r-online-store/x/abc', width: 800, height: 600 }),
  }))
}

const optionsOfLastUpload = () => uploadStream.mock.calls.at(-1)![0] as Record<string, unknown>

describe('CloudinaryService — guardar ya redimensionado (README §35.6)', () => {
  beforeEach(() => {
    uploadStream.mockReset()
    mockUpload()
  })

  it('reseñas: guarda la foto limitada a 1000 px con calidad automática', async () => {
    await new CloudinaryService().uploadReviewImage(Buffer.from('x'), 'prod-1')
    expect(optionsOfLastUpload()).toMatchObject({
      folder: 'h2r-online-store/reviews',
      transformation: [{ width: 1000, crop: 'limit', quality: 'auto:good' }],
    })
  })

  it('kits y combos: 1600 px en desktop y 1080 px en mobile', async () => {
    const service = new CloudinaryService()
    await service.uploadKitImage(Buffer.from('x'), 'combo-fz', 'desktop')
    expect(optionsOfLastUpload()).toMatchObject({
      folder: 'h2r-online-store/kits',
      transformation: [{ width: 1600, crop: 'limit', quality: 'auto:good' }],
    })
    await service.uploadKitImage(Buffer.from('x'), 'combo-fz', 'mobile')
    expect(optionsOfLastUpload()).toMatchObject({ transformation: [{ width: 1080, crop: 'limit', quality: 'auto:good' }] })
  })

  it('productos, banners y revisores siguen guardando el original', async () => {
    const service = new CloudinaryService()
    await service.uploadProductImage(Buffer.from('x'), 'SKU-1')
    expect(optionsOfLastUpload()).not.toHaveProperty('transformation')
    await service.uploadHeroBannerImage(Buffer.from('x'), 'hero')
    expect(optionsOfLastUpload()).not.toHaveProperty('transformation')
    await service.uploadReviewerPhoto(Buffer.from('x'), 'ana')
    expect(optionsOfLastUpload()).not.toHaveProperty('transformation')
  })
})
