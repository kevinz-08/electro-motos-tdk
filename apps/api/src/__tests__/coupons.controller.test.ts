import 'reflect-metadata'
import { describe, it, expect, vi } from 'vitest'
import type { ICouponRepository, IOrderRepository, IBundlePricingSource, Coupon } from '@h2r/domain'
import { CouponsController } from '../coupons/coupons.controller'

/**
 * POST /coupons/validate con kits/combos: las unidades que forman un kit completo ya
 * llevan descuento, así que el cupón solo cuenta lo que queda suelto.
 */

const COUPON: Coupon = {
  id: 'c1',
  code: 'PROMO10',
  type: 'PERCENTAGE',
  value: 1000, // 10 %
  restriction: 'NONE',
  scope: 'STORE',
  allowGuest: true,
  isActive: true,
  expiresAt: new Date(Date.now() + 86_400_000),
  createdAt: new Date('2026-01-01'),
  categoryIds: [],
  productId: null,
}

const COMBO = {
  id: 'k1', name: 'Combo', kind: 'COMBO' as const, discountCents: 20_000, isActive: true, deletedAt: null,
  items: [{ productId: 'A', quantity: 1 }, { productId: 'B', quantity: 2 }],
}

function setup(definitions: unknown[] = [COMBO]) {
  const couponRepo = {
    findByCode: vi.fn().mockResolvedValue(COUPON),
    hasActiveRedemption: vi.fn().mockResolvedValue(false),
  } as unknown as ICouponRepository
  const orderRepo = { hasApprovedOrders: vi.fn().mockResolvedValue(false) } as unknown as IOrderRepository
  const bundleSource = { findBundlesForPricing: vi.fn().mockResolvedValue(definitions) } as unknown as IBundlePricingSource & {
    findBundlesForPricing: ReturnType<typeof vi.fn>
  }
  return { controller: new CouponsController(couponRepo, orderRepo, bundleSource), bundleSource }
}

const item = (productId: string, price: number, quantity: number) => ({
  productId, categoryId: 'cat', parentCategoryId: null, price, quantity,
})

describe('CouponsController.validate — kits y combos', () => {
  it('sin bundles se comporta como siempre y no consulta kits', async () => {
    const { controller, bundleSource } = setup()
    const r = await controller.validate(
      { code: 'PROMO10', items: [item('A', 100_000, 1), item('B', 50_000, 2)] },
      undefined,
    )
    expect(bundleSource.findBundlesForPricing).not.toHaveBeenCalled()
    expect(r.discount).toBe(20_000) // 10 % de 200.000
  })

  it('un combo completo queda fuera del cupón: solo cuenta lo suelto', async () => {
    const { controller, bundleSource } = setup()
    const r = await controller.validate(
      {
        code: 'PROMO10',
        // combo (1 A + 2 B) + 1 A suelto
        items: [item('A', 100_000, 2), item('B', 50_000, 2)],
        bundles: [{ kitId: 'k1', quantity: 1 }],
      },
      undefined,
    )
    expect(bundleSource.findBundlesForPricing).toHaveBeenCalledWith(['k1'])
    expect(r.discount).toBe(10_000) // 10 % de 100.000 (1 A suelto)
    expect(r.eligibleProductIds).toEqual(['A'])
  })

  it('si el carrito solo tiene el combo, el cupón no aplica', async () => {
    const { controller } = setup()
    await expect(
      controller.validate(
        {
          code: 'PROMO10',
          items: [item('A', 100_000, 1), item('B', 50_000, 2)],
          bundles: [{ kitId: 'k1', quantity: 1 }],
        },
        undefined,
      ),
    ).rejects.toMatchObject({ message: 'Los kits y combos ya incluyen descuento: el cupón no aplica a ellos' })
  })

  it('un kit inexistente o sin descuento no bloquea el cupón', async () => {
    const { controller } = setup([])
    const r = await controller.validate(
      {
        code: 'PROMO10',
        items: [item('A', 100_000, 1), item('B', 50_000, 2)],
        bundles: [{ kitId: 'otro', quantity: 1 }],
      },
      undefined,
    )
    expect(r.discount).toBe(20_000)
  })
})
