import { describe, it, expect, vi } from 'vitest'
import { ValidateCoupon } from '@/domain/use-cases/coupons/ValidateCoupon'
import type { ICouponRepository } from '@/domain/repositories/ICouponRepository'
import type { IOrderRepository } from '@/domain/repositories/IOrderRepository'
import type { Coupon } from '@/domain/entities/Coupon'
import type { ValidateCouponItem } from '@/domain/use-cases/coupons/ValidateCoupon'
import {
  COUPON_NOT_APPLICABLE_TO_BUNDLES_MESSAGE,
  COUPON_REQUIRES_ACCOUNT_MESSAGE,
  COUPON_FIRST_PURCHASE_REQUIRES_ACCOUNT_MESSAGE,
} from '@/domain/use-cases/coupons/ValidateCoupon'

// ── Factories ─────────────────────────────────────────────────────────────────

function makeCoupon(overrides?: Partial<Coupon>): Coupon {
  return {
    id: 'coupon-1',
    code: 'HALLOWEEN20',
    type: 'PERCENTAGE',
    value: 2000, // 20% (en centésimas de porcentaje: 20 * 100)
    restriction: 'NONE',
    scope: 'CATEGORY',
    allowGuest: false,
    isActive: true,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 días adelante
    createdAt: new Date('2026-01-01'),
    categoryIds: ['cat-1'],
    productId: null,
    ...overrides,
  }
}

function makeItem(overrides?: Partial<ValidateCouponItem>): ValidateCouponItem {
  return {
    productId: 'prod-1',
    categoryId: 'cat-1',
    parentCategoryId: null,
    price: 10000000, // 100.000 COP en centavos
    quantity: 1,
    ...overrides,
  }
}

function makeRepos(coupon: Coupon | null, opts?: {
  hasActiveRedemption?: boolean
  hasApprovedOrders?: boolean
}) {
  const couponRepo = {
    findByCode: vi.fn().mockResolvedValue(coupon),
    hasActiveRedemption: vi.fn().mockResolvedValue(opts?.hasActiveRedemption ?? false),
  } as unknown as ICouponRepository

  const orderRepo = {
    hasApprovedOrders: vi.fn().mockResolvedValue(opts?.hasApprovedOrders ?? false),
  } as unknown as IOrderRepository

  return { couponRepo, orderRepo }
}

const INPUT_BASE = {
  code: 'HALLOWEEN20',
  userId: 'user-1',
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('ValidateCoupon', () => {
  it('retorna err(NOT_FOUND) cuando el cupón no existe', async () => {
    const { couponRepo, orderRepo } = makeRepos(null)
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_FOUND')
  })

  it('retorna err(VALIDATION_ERROR) cuando el cupón está desactivado', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ isActive: false }))
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  it('retorna err(VALIDATION_ERROR) cuando el cupón está vencido', async () => {
    const { couponRepo, orderRepo } = makeRepos(
      makeCoupon({ expiresAt: new Date('2020-01-01') }),
    )
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  it('retorna err(VALIDATION_ERROR) ONCE_PER_CUSTOMER cuando el cliente ya lo usó', async () => {
    const { couponRepo, orderRepo } = makeRepos(
      makeCoupon({ restriction: 'ONCE_PER_CUSTOMER' }),
      { hasActiveRedemption: true },
    )
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
    expect(couponRepo.hasActiveRedemption).toHaveBeenCalledWith('coupon-1', { userId: 'user-1', buyerIdKey: null })
  })

  it('retorna err(VALIDATION_ERROR) FIRST_PURCHASE cuando el cliente ya tiene pedidos aprobados', async () => {
    const { couponRepo, orderRepo } = makeRepos(
      makeCoupon({ restriction: 'FIRST_PURCHASE' }),
      { hasApprovedOrders: true },
    )
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
    expect(orderRepo.hasApprovedOrders).toHaveBeenCalledWith({ userId: 'user-1', buyerIdKey: null })
  })

  it('retorna err(VALIDATION_ERROR) cuando ningún ítem del carrito está dentro del scope', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ categoryIds: ['cat-cascos'] }))
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE,
      items: [makeItem({ categoryId: 'cat-baterias', parentCategoryId: null })],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  // ── Happy path — CATEGORY (categoría directa) ─────────────────────────────

  it('aplica el descuento de porcentaje sobre el subtotal elegible (scope CATEGORY directa)', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ value: 2000 })) // 20%
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE,
      items: [makeItem({ price: 10000000, quantity: 2 })], // subtotal 200.000 COP
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      // 20% de 20.000.000 centavos = 4.000.000 centavos
      expect(result.value.discount).toBe(4000000)
      expect(result.value.eligibleProductIds).toEqual(['prod-1'])
    }
  })

  it('CATEGORY: aplica en cascada cuando el ítem está en una subcategoría del scope', async () => {
    const coupon = makeCoupon({ categoryIds: ['cat-padre'], productId: null })
    const { couponRepo, orderRepo } = makeRepos(coupon)
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE,
      items: [makeItem({ categoryId: 'cat-hija', parentCategoryId: 'cat-padre' })],
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.eligibleProductIds).toEqual(['prod-1'])
  })

  it('CATEGORY multi: cubre ítems de cualquiera de las categorías configuradas', async () => {
    const coupon = makeCoupon({ categoryIds: ['cat-cascos', 'cat-baterias'], productId: null })
    const { couponRepo, orderRepo } = makeRepos(coupon)
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE,
      items: [
        makeItem({ productId: 'prod-casco', categoryId: 'cat-cascos', price: 5000000, quantity: 1 }),
        makeItem({ productId: 'prod-bateria', categoryId: 'cat-baterias', price: 3000000, quantity: 2 }),
        makeItem({ productId: 'prod-aceite', categoryId: 'cat-lubricantes', price: 2000000, quantity: 1 }),
      ],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      // Solo casco (5M) y 2 baterías (6M) son elegibles → subtotal 11M
      // 20% de 11.000.000 = 2.200.000
      expect(result.value.eligibleProductIds).toEqual(expect.arrayContaining(['prod-casco', 'prod-bateria']))
      expect(result.value.eligibleProductIds).not.toContain('prod-aceite')
      expect(result.value.discount).toBe(2200000)
    }
  })

  // ── Happy path — STORE ─────────────────────────────────────────────────────

  it('STORE: todos los ítems del carrito son elegibles sin importar su categoría', async () => {
    const coupon = makeCoupon({ scope: 'STORE', categoryIds: [], productId: null, value: 1000 }) // 10%
    const { couponRepo, orderRepo } = makeRepos(coupon)
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE,
      items: [
        makeItem({ productId: 'prod-a', categoryId: 'cat-x', price: 4000000, quantity: 1 }),
        makeItem({ productId: 'prod-b', categoryId: 'cat-y', price: 6000000, quantity: 1 }),
      ],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      // 10% de 10.000.000 = 1.000.000
      expect(result.value.discount).toBe(1000000)
      expect(result.value.eligibleProductIds).toEqual(expect.arrayContaining(['prod-a', 'prod-b']))
    }
  })

  // ── Happy path — PRODUCT ──────────────────────────────────────────────────

  it('PRODUCT: solo el producto exacto es elegible', async () => {
    const coupon = makeCoupon({ scope: 'PRODUCT', categoryIds: [], productId: 'prod-casco-rojo' })
    const { couponRepo, orderRepo } = makeRepos(coupon)
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE,
      items: [
        makeItem({ productId: 'prod-casco-rojo', price: 5000000, quantity: 1 }),
        makeItem({ productId: 'prod-bateria', price: 3000000, quantity: 2 }),
      ],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.eligibleProductIds).toEqual(['prod-casco-rojo'])
      // 20% de 5.000.000 centavos = 1.000.000 centavos (solo el casco, no la batería)
      expect(result.value.discount).toBe(1000000)
    }
  })

  it('descuento FIXED: no supera el subtotal elegible', async () => {
    const coupon = makeCoupon({ type: 'FIXED', value: 999900000 }) // 9.999.000 COP
    const { couponRepo, orderRepo } = makeRepos(coupon)
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE,
      items: [makeItem({ price: 5000000, quantity: 1 })], // subtotal: 50.000 COP
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      // El descuento fijo no puede superar el subtotal
      expect(result.value.discount).toBe(5000000)
    }
  })

  it('NONE restriction: no consulta hasActiveRedemption ni hasApprovedOrders', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ restriction: 'NONE' }))
    await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(couponRepo.hasActiveRedemption).not.toHaveBeenCalled()
    expect(orderRepo.hasApprovedOrders).not.toHaveBeenCalled()
  })

  it('ONCE_PER_CUSTOMER: permite si el cliente NO ha usado el cupón antes', async () => {
    const { couponRepo, orderRepo } = makeRepos(
      makeCoupon({ restriction: 'ONCE_PER_CUSTOMER' }),
      { hasActiveRedemption: false },
    )
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(result.ok).toBe(true)
  })

  it('FIRST_PURCHASE: permite si el cliente NO tiene pedidos aprobados previos', async () => {
    const { couponRepo, orderRepo } = makeRepos(
      makeCoupon({ restriction: 'FIRST_PURCHASE' }),
      { hasApprovedOrders: false },
    )
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, items: [makeItem()],
    })
    expect(result.ok).toBe(true)
  })

  // ── Guest checkout (README §22.5) ───────────────────────────────────────────

  const GUEST = { code: 'HALLOWEEN20', userId: null }

  it('invitado: rechaza con FORBIDDEN un cupón sin allowGuest (default)', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ allowGuest: false }))
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...GUEST, buyerIdKey: 'CC:123456', items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('FORBIDDEN')
      expect(result.error.message).toBe(COUPON_REQUIRES_ACCOUNT_MESSAGE)
    }
  })

  it('invitado: FIRST_PURCHASE siempre exige cuenta, aunque allowGuest sea true', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ restriction: 'FIRST_PURCHASE', allowGuest: true }))
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...GUEST, buyerIdKey: 'CC:123456', items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('FORBIDDEN')
      expect(result.error.message).toBe(COUPON_FIRST_PURCHASE_REQUIRES_ACCOUNT_MESSAGE)
    }
    expect(orderRepo.hasApprovedOrders).not.toHaveBeenCalled()
  })

  it('invitado: NONE con allowGuest se aplica sin documento', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ restriction: 'NONE', allowGuest: true }))
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...GUEST, items: [makeItem()],
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.couponId).toBe('coupon-1')
  })

  it('invitado: ONCE_PER_CUSTOMER exige documento', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ restriction: 'ONCE_PER_CUSTOMER', allowGuest: true }))
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...GUEST, items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toMatch(/documento/)
    expect(couponRepo.hasActiveRedemption).not.toHaveBeenCalled()
  })

  it('invitado: ONCE_PER_CUSTOMER rastrea el uso por documento', async () => {
    const { couponRepo, orderRepo } = makeRepos(
      makeCoupon({ restriction: 'ONCE_PER_CUSTOMER', allowGuest: true }),
      { hasActiveRedemption: true },
    )
    const result = await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...GUEST, buyerIdKey: 'CC:123456', items: [makeItem()],
    })
    expect(result.ok).toBe(false)
    expect(couponRepo.hasActiveRedemption).toHaveBeenCalledWith('coupon-1', { userId: null, buyerIdKey: 'CC:123456' })
  })

  it('usuario: FIRST_PURCHASE también verifica pedidos previos por documento', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ restriction: 'FIRST_PURCHASE' }))
    await new ValidateCoupon(couponRepo, orderRepo).execute({
      ...INPUT_BASE, buyerIdKey: 'CC:123456', items: [makeItem()],
    })
    expect(orderRepo.hasApprovedOrders).toHaveBeenCalledWith({ userId: 'user-1', buyerIdKey: 'CC:123456' })
  })
})

describe('ValidateCoupon — kits y combos', () => {
  const storeCoupon = () => makeCoupon({ scope: 'STORE', type: 'PERCENTAGE', value: 1000 }) // 10 %

  it('no aplica el cupón a unidades que pertenecen a un kit/combo', async () => {
    const { couponRepo, orderRepo } = makeRepos(storeCoupon())
    const useCase = new ValidateCoupon(couponRepo, orderRepo)
    const result = await useCase.execute({
      ...INPUT_BASE,
      items: [makeItem({ quantity: 2, bundledQuantity: 2 })],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('VALIDATION_ERROR')
      expect(result.error.message).toBe(COUPON_NOT_APPLICABLE_TO_BUNDLES_MESSAGE)
    }
  })

  it('con un kit y un producto suelto, el descuento solo cuenta el producto suelto', async () => {
    const { couponRepo, orderRepo } = makeRepos(storeCoupon())
    const useCase = new ValidateCoupon(couponRepo, orderRepo)
    const result = await useCase.execute({
      ...INPUT_BASE,
      items: [
        makeItem({ productId: 'in-kit', quantity: 1, bundledQuantity: 1, price: 20_000_000 }),
        makeItem({ productId: 'loose', quantity: 1, price: 10_000_000 }),
      ],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.eligibleProductIds).toEqual(['loose'])
      expect(result.value.discount).toBe(1_000_000) // 10 % de 100.000 COP, no de 300.000
    }
  })

  it('el mismo producto suelto y dentro de un kit: solo cuentan las unidades sueltas', async () => {
    const { couponRepo, orderRepo } = makeRepos(storeCoupon())
    const useCase = new ValidateCoupon(couponRepo, orderRepo)
    const result = await useCase.execute({
      ...INPUT_BASE,
      items: [makeItem({ quantity: 3, bundledQuantity: 2 })],
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.discount).toBe(1_000_000) // solo 1 unidad × 100.000 COP × 10 %
  })

  it('cupón de producto: si ese producto va solo dentro de un kit, no aplica', async () => {
    const { couponRepo, orderRepo } = makeRepos(makeCoupon({ scope: 'PRODUCT', productId: 'prod-1', categoryIds: [] }))
    const useCase = new ValidateCoupon(couponRepo, orderRepo)
    const result = await useCase.execute({
      ...INPUT_BASE,
      items: [makeItem({ quantity: 1, bundledQuantity: 1 }), makeItem({ productId: 'other' })],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toBe('Este cupón no aplica a los productos en tu carrito')
  })

  it('sin bundledQuantity se comporta como antes (compatibilidad)', async () => {
    const { couponRepo, orderRepo } = makeRepos(storeCoupon())
    const useCase = new ValidateCoupon(couponRepo, orderRepo)
    const result = await useCase.execute({ ...INPUT_BASE, items: [makeItem({ quantity: 2 })] })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.discount).toBe(2_000_000)
  })
})
