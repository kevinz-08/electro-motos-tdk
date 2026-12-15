import { describe, expect, it } from 'vitest'
import { bundlePieceCount, bundleSavingsPercent } from './bundle-info'

describe('bundleSavingsPercent', () => {
  it('redondea hacia abajo', () => {
    expect(bundleSavingsPercent({ discountCents: 1_999, itemsTotal: 10_000 })).toBe(19)
  })
  it('sin descuento o sin total es 0', () => {
    expect(bundleSavingsPercent({ discountCents: 0, itemsTotal: 10_000 })).toBe(0)
    expect(bundleSavingsPercent({ discountCents: 500, itemsTotal: 0 })).toBe(0)
  })
  it('descuentos pequeños (<1 %) no se muestran como 1 %', () => {
    expect(bundleSavingsPercent({ discountCents: 50, itemsTotal: 10_000 })).toBe(0)
  })
})

describe('bundlePieceCount', () => {
  it('suma las cantidades', () => {
    expect(bundlePieceCount([{ quantity: 1 }, { quantity: 2 }, { quantity: 4 }])).toBe(7)
    expect(bundlePieceCount([])).toBe(0)
  })
})
