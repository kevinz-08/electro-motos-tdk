import { Injectable } from '@nestjs/common'
import type { IReviewImageStorage, ReviewImageInput } from '@h2r/domain'
import { CloudinaryService } from './CloudinaryService'

/** Fotos de reseñas en Cloudinary (carpeta h2r-online-store/reviews). README §35.4. */
@Injectable()
export class ReviewImageStorageService implements IReviewImageStorage {
  constructor(private readonly cloudinary: CloudinaryService) {}

  async upload(image: ReviewImageInput, productId: string): Promise<{ url: string; publicId: string }> {
    const result = await this.cloudinary.uploadReviewImage(Buffer.from(image.data), productId)
    return { url: result.secureUrl, publicId: result.publicId }
  }

  async delete(publicId: string): Promise<void> {
    // Solo la carpeta de reseñas: nunca borra una imagen de producto, kit o banner.
    if (!publicId.startsWith('h2r-online-store/reviews/')) return
    await this.cloudinary.deleteImage(publicId)
  }
}
