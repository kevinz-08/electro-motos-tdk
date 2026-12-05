import { describe, it, expect } from 'vitest'
import { validate } from 'class-validator'
import { plainToInstance } from 'class-transformer'
import { MAX_PRODUCT_IMAGES } from '@h2r/domain'
import { CreateProductDto } from '../admin/dto/create-product.dto'
import { UpdateProductDto } from '../admin/dto/update-product.dto'

const urls = (n: number) => Array.from({ length: n }, (_, i) => `https://res.cloudinary.com/x/image/upload/p${i}.jpg`)

const validCreate = {
  name: 'Pastillas', slug: 'pastillas', description: 'Desc', price: 1000, stock: 1, sku: 'SKU-1', categoryId: 'cat-1',
}

describe('Límite de imágenes por producto', () => {
  it('el máximo es 6', () => {
    expect(MAX_PRODUCT_IMAGES).toBe(6)
  })

  it('CreateProductDto acepta 6 imágenes y rechaza 7', async () => {
    const ok = await validate(plainToInstance(CreateProductDto, { ...validCreate, images: urls(6) }))
    expect(ok).toHaveLength(0)
    const bad = await validate(plainToInstance(CreateProductDto, { ...validCreate, images: urls(7) }))
    expect(bad.some((e) => e.property === 'images')).toBe(true)
  })

  it('UpdateProductDto acepta 6 imágenes y rechaza 7', async () => {
    expect(await validate(plainToInstance(UpdateProductDto, { images: urls(6) }))).toHaveLength(0)
    const bad = await validate(plainToInstance(UpdateProductDto, { images: urls(7) }))
    expect(bad.some((e) => e.property === 'images')).toBe(true)
  })
})
