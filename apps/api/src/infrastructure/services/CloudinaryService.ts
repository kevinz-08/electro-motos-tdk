import { Injectable } from '@nestjs/common'
import { v2 as cloudinary } from 'cloudinary'

export interface UploadResult {
  publicId: string
  url: string
  secureUrl: string
  width: number
  height: number
}

@Injectable()
export class CloudinaryService {
  constructor() {
    cloudinary.config({
      cloud_name: process.env['CLOUDINARY_CLOUD_NAME'],
      api_key: process.env['CLOUDINARY_API_KEY'],
      api_secret: process.env['CLOUDINARY_API_SECRET'],
      secure: true,
    })
  }

  /**
   * @param storeResized true = "transformación al subir": Cloudinary GUARDA la imagen ya limitada
   *   a `transform.width` y con calidad automática, en vez del original (una foto de celular de
   *   3–5 MB queda en ~150–300 KB). Ahorra almacenamiento; la imagen nunca se muestra más grande
   *   que ese ancho, así que no se pierde nada visible. El original NO se conserva.
   */
  private async uploadImage(
    file: Buffer,
    folder: string,
    publicIdPrefix: string,
    transform: { width: number; crop?: string },
    { storeResized = false }: { storeResized?: boolean } = {},
  ): Promise<UploadResult> {
    const uploaded = await new Promise<{ public_id: string; width: number; height: number }>(
      (resolve, reject) => {
        cloudinary.uploader
          .upload_stream(
            {
              folder,
              public_id: `${publicIdPrefix}-${Date.now()}`,
              ...(storeResized && {
                transformation: [{ width: transform.width, crop: transform.crop ?? 'limit', quality: 'auto:good' }],
              }),
            },
            (error, result) => {
              if (error || !result) { reject(error ?? new Error('Upload failed')); return }
              resolve({ public_id: result.public_id, width: result.width, height: result.height })
            },
          )
          .end(file)
      },
    )

    const optimizedUrl = cloudinary.url(uploaded.public_id, {
      transformation: [{ fetch_format: 'auto', quality: 'auto', ...transform }],
      secure: true,
    })

    return {
      publicId: uploaded.public_id,
      url: optimizedUrl,
      secureUrl: optimizedUrl,
      width: uploaded.width,
      height: uploaded.height,
    }
  }

  async uploadProductImage(file: Buffer, productSku: string): Promise<UploadResult> {
    return this.uploadImage(file, 'h2r-online-store/products', productSku, { width: 1200, crop: 'limit' })
  }

  /**
   * Hero es full-bleed en el home. Desktop (horizontal) necesita 1920px de ancho;
   * mobile (vertical) se limita a 1080px de ancho, suficiente para pantallas 3x.
   */
  async uploadHeroBannerImage(file: Buffer, slug: string, variant: 'desktop' | 'mobile' = 'desktop'): Promise<UploadResult> {
    const width = variant === 'mobile' ? 1080 : 1920
    return this.uploadImage(file, 'h2r-online-store/hero-banners', `${slug}-${variant}`, { width, crop: 'limit' })
  }

  /** Pop-up promocional (README §25.1): 1600px en desktop, 1080px en la variante vertical. */
  async uploadPromoModalImage(file: Buffer, variant: 'desktop' | 'mobile' = 'desktop'): Promise<UploadResult> {
    const width = variant === 'mobile' ? 1080 : 1600
    return this.uploadImage(file, 'h2r-online-store/promo-modal', `promo-${variant}`, { width, crop: 'limit' })
  }

  /**
   * Imagen del kit o combo (home, /kits y /combos; ambos usan esta subida): banner ancho en desktop
   * (1600px), 1080px en mobile. Se guarda ya redimensionada (`storeResized`, README §35.6).
   */
  async uploadKitImage(file: Buffer, slug: string, variant: 'desktop' | 'mobile' = 'desktop'): Promise<UploadResult> {
    const width = variant === 'mobile' ? 1080 : 1600
    return this.uploadImage(file, 'h2r-online-store/kits', `${slug}-${variant}`, { width, crop: 'limit' }, { storeResized: true })
  }

  /** Foto del revisor tecnico (Fase 5, H-21): cuadrada, 800 px alcanzan para la pagina de autor. */
  async uploadReviewerPhoto(file: Buffer, slug: string): Promise<UploadResult> {
    return this.uploadImage(file, 'h2r-online-store/reviewers', slug, { width: 800, crop: 'limit' })
  }

  /** Foto de una reseña abierta (README §35.4). Se guarda ya redimensionada (`storeResized`, README §35.6). */
  async uploadReviewImage(file: Buffer, productId: string): Promise<UploadResult> {
    const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'producto'
    return this.uploadImage(file, 'h2r-online-store/reviews', safeId, { width: 1000, crop: 'limit' }, { storeResized: true })
  }

  async deleteImage(publicId: string): Promise<void> {
    await cloudinary.uploader.destroy(publicId)
  }
}
