import { describe, it, expect, vi } from 'vitest'
import { CreateOrder } from '@/domain/use-cases/orders/CreateOrder'
import { QuoteShipping } from '@/domain/use-cases/shipping/QuoteShipping'
import { ValidateCoupon } from '@/domain/use-cases/coupons/ValidateCoupon'
import { ok, err, AppError } from '@/domain/shared/Result'
import type { IOrderRepository } from '@/domain/repositories/IOrderRepository'
import type { IProductRepository } from '@/domain/repositories/IProductRepository'
import type { IPaymentService } from '@/domain/services/IPaymentService'
import type { Product } from '@/domain/entities/Product'
import type { Order } from '@/domain/entities/Order'

// ── Factories ─────────────────────────────────────────────────────────────────

function makeProduct(overrides?: Partial<Product>): Product {
  return {
    id: 'prod-1',
    name: 'Batería 12V',
    slug: 'bateria-12v',
    description: 'Batería estándar para motos',
    price: 5000000, // 50,000 COP en centavos
    stock: 10,
    sku: 'BAT-12V',
    images: [],
    isActive: true,
    weightKg: null,
    heightCm: null,
    widthCm: null,
    lengthCm: null,
    categoryId: 'cat-1',
    createdAt: new Date('2025-01-01'),
    updatedAt: new Date('2025-01-01'),
    ...overrides,
  }
}

function makeOrder(overrides?: Partial<Order>): Order {
  return {
    id: 'order-1',
    userId: 'user-1',
    contactEmail: 'cliente@example.com',
    status: 'PENDING',
    total: 5000000,
    shippingAddress: {
      fullName: 'Carlos Pérez',
      address: 'Calle 123 #45-67',
      city: 'Bogotá',
      department: 'Cundinamarca',
      phone: '3001234567',
    },
    buyer: { idType: 'CC', idNumber: '1000123456' },
    paymentProvider: 'WOMPI',
    deliveryMethod: 'HOME_DELIVERY',
    shippingTotal: 0,
    createdAt: new Date('2025-01-01'),
    ...overrides,
  }
}

const SHIPPING = {
  fullName: 'Carlos Pérez',
  address: 'Calle 123 #45-67',
  city: 'Bogotá',
  department: 'Cundinamarca',
  phone: '3001234567',
  cityCode: '11001000',
  subdivisionCode: '11',
} as const

/** Mock mínimo de QuoteShipping — evita instanciar la clase real con sus dependencias. */
function makeQuoteShippingMock(result: Awaited<ReturnType<QuoteShipping['execute']>>) {
  return { execute: vi.fn().mockResolvedValue(result) } as unknown as QuoteShipping
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('CreateOrder', () => {
  it('retorna ok con el total calculado correctamente en el happy path', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price * 2 })

    const productRepo = {
      findById: vi.fn().mockResolvedValue(product),
    } as unknown as IProductRepository

    const orderRepo = {
      create: vi.fn().mockResolvedValue(order),
    } as unknown as IOrderRepository

    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null,
        reference: 'ORDER-order-1-123',
        integritySignature: 'abc123',
        publicKey: 'pub-key',
        amountInCents: order.total,
        currency: 'COP',
      }),
    } as unknown as IPaymentService

    const result = await new CreateOrder(orderRepo, productRepo, paymentService).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 2 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.order.total).toBe(product.price * 2)
    }
  })

  it('llama a orderRepo.create con los ítems resueltos y el total correcto', async () => {
    const product = makeProduct({ price: 3000000 })
    const order = makeOrder({ total: product.price * 3 })

    const productRepo = {
      findById: vi.fn().mockResolvedValue(product),
    } as unknown as IProductRepository

    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository

    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({ externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk', amountInCents: order.total, currency: 'COP' }),
    } as unknown as IPaymentService

    await new CreateOrder(orderRepo, productRepo, paymentService).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 3 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      total: product.price * 3,
      items: [{ productId: 'prod-1', quantity: 3, priceAtPurchase: product.price, compareAtPriceAtPurchase: null }],
    }))
  })

  it('retorna err(STOCK_UNAVAILABLE) cuando la cantidad supera el stock disponible', async () => {
    const product = makeProduct({ stock: 2 })

    const productRepo = {
      findById: vi.fn().mockResolvedValue(product),
    } as unknown as IProductRepository

    const result = await new CreateOrder(
      {} as IOrderRepository,
      productRepo,
      {} as IPaymentService,
    ).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 5 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('STOCK_UNAVAILABLE')
  })

  it('retorna err(NOT_FOUND) cuando el producto no existe en el repositorio', async () => {
    const productRepo = {
      findById: vi.fn().mockResolvedValue(null),
    } as unknown as IProductRepository

    const result = await new CreateOrder(
      {} as IOrderRepository,
      productRepo,
      {} as IPaymentService,
    ).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-inexistente', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_FOUND')
  })

  it('retorna err(VALIDATION_ERROR) cuando la cantidad del ítem es 0', async () => {
    const result = await new CreateOrder(
      {} as IOrderRepository,
      { findById: vi.fn() } as unknown as IProductRepository,
      {} as IPaymentService,
    ).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 0 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  it('COD: crea el pedido vía createPaidOrder y no llama a paymentService', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price * 2, paymentProvider: 'COD', status: 'COD_CONFIRMED' })

    const productRepo = {
      findById: vi.fn().mockResolvedValue(product),
    } as unknown as IProductRepository

    const createPaidOrder = vi.fn().mockResolvedValue(order)
    const create = vi.fn()
    const orderRepo = { createPaidOrder, create } as unknown as IOrderRepository

    const createTransaction = vi.fn()
    const paymentService = { createTransaction } as unknown as IPaymentService

    const result = await new CreateOrder(orderRepo, productRepo, paymentService).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 2 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'COD',
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.order.status).toBe('COD_CONFIRMED')
      expect(result.value.payment).toBeNull()
    }
    expect(createPaidOrder).toHaveBeenCalledWith(expect.objectContaining({
      total: product.price * 2,
      paymentProvider: 'COD',
    }))
    expect(create).not.toHaveBeenCalled()
    expect(createTransaction).not.toHaveBeenCalled()
  })

  it('retorna err(VALIDATION_ERROR) cuando el producto está inactivo', async () => {
    const product = makeProduct({ isActive: false })

    const productRepo = {
      findById: vi.fn().mockResolvedValue(product),
    } as unknown as IProductRepository

    const result = await new CreateOrder(
      {} as IOrderRepository,
      productRepo,
      {} as IPaymentService,
    ).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  // ── chargeShippingOnline: sumar el flete cotizado al cobro online ──────────

  it('chargeShippingOnline: suma el flete cotizado al total y lo persiste en shippingTotal', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price * 2 + 9000, shippingTotal: 9000 })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 9000, freeShipping: false }))

    const result = await new CreateOrder(orderRepo, productRepo, paymentService, quoteShipping).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 2 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      chargeShippingOnline: true,
    })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.shippingQuoteFallback).toBe(false)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      total: product.price * 2 + 9000,
      shippingTotal: 9000,
    }))
  })

  it('chargeShippingOnline: freeShipping deja shippingTotal en 0', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 0, freeShipping: true }))

    await new CreateOrder(orderRepo, productRepo, paymentService, quoteShipping).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      chargeShippingOnline: true,
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ shippingTotal: 0, total: product.price }))
  })

  it('chargeShippingOnline: si QuoteShipping falla, degrada a shippingTotal 0 y marca shippingQuoteFallback', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const quoteShipping = makeQuoteShippingMock(err(new AppError('INTERNAL_ERROR', 'Vendelo caído')))

    const result = await new CreateOrder(orderRepo, productRepo, paymentService, quoteShipping).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      chargeShippingOnline: true,
    })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.shippingQuoteFallback).toBe(true)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ shippingTotal: 0 }))
  })

  it('chargeShippingOnline: sin cityCode/subdivisionCode degrada a shippingTotal 0 sin llamar a QuoteShipping', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 9000, freeShipping: false }))
    const incompleteAddress = { ...SHIPPING, cityCode: undefined, subdivisionCode: undefined }

    const result = await new CreateOrder(orderRepo, productRepo, paymentService, quoteShipping).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: incompleteAddress,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      chargeShippingOnline: true,
    })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.shippingQuoteFallback).toBe(true)
    expect(quoteShipping.execute).not.toHaveBeenCalled()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ shippingTotal: 0 }))
  })

  it('chargeShippingOnline: sin quoteShipping inyectado (constructor de 3 args) degrada sin lanzar', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService

    // Sin 4º argumento — mismo patrón que el resto de los tests de este archivo.
    const result = await new CreateOrder(orderRepo, productRepo, paymentService).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      chargeShippingOnline: true,
    })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.shippingQuoteFallback).toBe(true)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ shippingTotal: 0 }))
  })

  it('chargeShippingOnline: el tope maxShippingChargeCents recorta el monto cotizado', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price + 5000, shippingTotal: 5000 })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 50000, freeShipping: false }))

    await new CreateOrder(orderRepo, productRepo, paymentService, quoteShipping).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      chargeShippingOnline: true,
      maxShippingChargeCents: 5000,
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      shippingTotal: 5000,
      total: product.price + 5000,
    }))
  })

  it('paymentProvider COD con chargeShippingOnline:true deja shippingTotal en 0 y guarda el flete aparte (codShippingDue)', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price, paymentProvider: 'COD', status: 'COD_CONFIRMED' })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const createPaidOrder = vi.fn().mockResolvedValue(order)
    const orderRepo = { createPaidOrder } as unknown as IOrderRepository
    const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 9000, freeShipping: false }))

    await new CreateOrder(orderRepo, productRepo, {} as IPaymentService, quoteShipping).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'COD',
      chargeShippingOnline: true,
    })

    // COD cotiza solo con método COD para registrar el flete que se paga al recibir; nunca entra a total/shippingTotal.
    expect(quoteShipping.execute).toHaveBeenCalledTimes(1)
    expect(quoteShipping.execute).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'COD' }))
    expect(createPaidOrder).toHaveBeenCalledWith(expect.objectContaining({
      shippingTotal: 0, total: product.price, codShippingDue: 9000,
    }))
  })

  it('STORE_PICKUP: deja shippingTotal en 0 y no llama a QuoteShipping aunque chargeShippingOnline sea true', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price, deliveryMethod: 'STORE_PICKUP' })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 9000, freeShipping: false }))

    const result = await new CreateOrder(orderRepo, productRepo, paymentService, quoteShipping).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      deliveryMethod: 'STORE_PICKUP',
      chargeShippingOnline: true,
    })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.shippingQuoteFallback).toBe(false)
    expect(quoteShipping.execute).not.toHaveBeenCalled()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      deliveryMethod: 'STORE_PICKUP',
      shippingTotal: 0,
      total: product.price,
    }))
  })

  it('sin deliveryMethod (undefined) persiste HOME_DELIVERY por default', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService

    await new CreateOrder(orderRepo, productRepo, paymentService).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ deliveryMethod: 'HOME_DELIVERY' }))
  })

  // ── Integración con ValidateCoupon ────────────────────────────────────────

  function makeValidateCouponMock(discount: number, eligibleProductIds: string[]) {
    return {
      execute: vi.fn().mockResolvedValue(ok({ discount, eligibleProductIds })),
    } as unknown as ValidateCoupon
  }

  it('rechaza el cupón con VALIDATION_ERROR cuando el método de pago es COD', async () => {
    const product = makeProduct()
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const validateCoupon = { execute: vi.fn() } as unknown as ValidateCoupon

    const result = await new CreateOrder(
      {} as IOrderRepository,
      productRepo,
      {} as IPaymentService,
      undefined,
      validateCoupon,
    ).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'COD',
      couponCode: 'DESCUENTO10',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
    expect(validateCoupon.execute).not.toHaveBeenCalled()
  })

  it('rechaza el cupón con VALIDATION_ERROR cuando el método de pago es MERCADO_PAGO', async () => {
    const product = makeProduct()
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const validateCoupon = { execute: vi.fn() } as unknown as ValidateCoupon

    const result = await new CreateOrder(
      {} as IOrderRepository,
      productRepo,
      {} as IPaymentService,
      undefined,
      validateCoupon,
    ).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'MERCADO_PAGO',
      couponCode: 'DESCUENTO10',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
    expect(validateCoupon.execute).not.toHaveBeenCalled()
  })

  it('aplica el descuento del cupón al total del pedido', async () => {
    const product = makeProduct({ price: 10000000, categoryId: 'cat-1' })
    const expectedTotal = product.price - 2000000 // 20% de 10.000.000
    const order = makeOrder({ total: expectedTotal })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: expectedTotal, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const validateCoupon = makeValidateCouponMock(2000000, ['prod-1'])

    await new CreateOrder(orderRepo, productRepo, paymentService, undefined, validateCoupon).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      couponCode: 'HALLOWEEN20',
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      total: expectedTotal,
      couponCode: 'HALLOWEEN20',
      discountAmount: 2000000,
    }))
  })

  it('el total nunca es negativo aunque el descuento supere el subtotal', async () => {
    const product = makeProduct({ price: 1000000, categoryId: 'cat-1' })
    const order = makeOrder({ total: 0 })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: 0, currency: 'COP',
      }),
    } as unknown as IPaymentService
    // Descuento más grande que el precio del producto
    const validateCoupon = makeValidateCouponMock(9999999, ['prod-1'])

    await new CreateOrder(orderRepo, productRepo, paymentService, undefined, validateCoupon).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      couponCode: 'MEGADEAL',
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ total: 0 }))
  })

  it('si ValidateCoupon falla, el pedido se rechaza con el error del cupón', async () => {
    const product = makeProduct()
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const validateCoupon = {
      execute: vi.fn().mockResolvedValue(err(new AppError('VALIDATION_ERROR', 'Cupón vencido'))),
    } as unknown as ValidateCoupon

    const result = await new CreateOrder(
      {} as IOrderRepository,
      productRepo,
      {} as IPaymentService,
      undefined,
      validateCoupon,
    ).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
      couponCode: 'EXPIRED',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  it('sin couponCode el pedido avanza normalmente sin llamar a ValidateCoupon', async () => {
    const product = makeProduct()
    const order = makeOrder({ total: product.price })
    const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
    const create = vi.fn().mockResolvedValue(order)
    const orderRepo = { create } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({
        externalId: null, reference: 'ref', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: order.total, currency: 'COP',
      }),
    } as unknown as IPaymentService
    const validateCoupon = { execute: vi.fn() } as unknown as ValidateCoupon

    await new CreateOrder(orderRepo, productRepo, paymentService, undefined, validateCoupon).execute({
      userId: 'user-1',
      items: [{ productId: 'prod-1', quantity: 1 }],
      shippingAddress: SHIPPING,
      buyer: { idType: 'CC', idNumber: '1000123456' },
      paymentProvider: 'WOMPI',
    })

    expect(validateCoupon.execute).not.toHaveBeenCalled()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ discountAmount: 0 }))
  })

  // ── COD con anticipo pre-envío ──────────────────────────────────────────────
  describe('COD con anticipo', () => {
    function setup(depositOrder?: Partial<Order>) {
      const product = makeProduct()
      const order = makeOrder({
        total: product.price, paymentProvider: 'COD', status: 'AWAITING_DEPOSIT', ...depositOrder,
      })
      const productRepo = { findById: vi.fn().mockResolvedValue(product) } as unknown as IProductRepository
      const create = vi.fn().mockResolvedValue(order)
      const createPaidOrder = vi.fn().mockResolvedValue(makeOrder({ paymentProvider: 'COD', status: 'COD_CONFIRMED' }))
      const orderRepo = { create, createPaidOrder } as unknown as IOrderRepository
      const createTransaction = vi.fn().mockResolvedValue({
        externalId: null, reference: 'ORDER-order-1-1', integritySignature: 'sig', publicKey: 'pk',
        amountInCents: 1500000, currency: 'COP',
      })
      const paymentService = { createTransaction } as unknown as IPaymentService
      const base = {
        userId: 'user-1',
        items: [{ productId: 'prod-1', quantity: 1 }],
        shippingAddress: SHIPPING,
        buyer: { idType: 'CC' as const, idNumber: '1000123456' },
        paymentProvider: 'COD' as const,
      }
      return { product, productRepo, create, createPaidOrder, createTransaction, orderRepo, paymentService, base }
    }

    it('con anticipo crea el pedido vía create() con codDepositAmount y abre la transacción Wompi', async () => {
      const t = setup()
      const result = await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService)
        .execute({ ...t.base, codDepositCents: 1500000 })

      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.value.order.status).toBe('AWAITING_DEPOSIT')
        expect(result.value.payment?.publicKey).toBe('pk')
      }
      expect(t.create).toHaveBeenCalledWith(expect.objectContaining({ paymentProvider: 'COD', codDepositAmount: 1500000 }))
      expect(t.createPaidOrder).not.toHaveBeenCalled()
      expect(t.createTransaction).toHaveBeenCalledTimes(1)
    })

    it('el anticipo se limita al total del pedido', async () => {
      const t = setup()
      await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService)
        .execute({ ...t.base, codDepositCents: t.product.price * 10 })

      expect(t.create).toHaveBeenCalledWith(expect.objectContaining({ codDepositAmount: t.product.price }))
    })

    it('el tope del anticipo incluye el flete COD (producto 5.000.000 + flete 1.200.000, anticipo configurado 15.000.000)', async () => {
      const t = setup()
      const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 1200000, freeShipping: false }))
      await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService, quoteShipping)
        .execute({ ...t.base, codDepositCents: 1500000 })

      expect(quoteShipping.execute).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'COD' }))
      // El anticipo configurado (1.500.000) cabe dentro de producto + flete → no se recorta.
      expect(t.create).toHaveBeenCalledWith(expect.objectContaining({
        codDepositAmount: 1500000, codShippingDue: 1200000, shippingTotal: 0, total: t.product.price,
      }))
    })

    it('un anticipo mayor que el producto ya no se recorta al valor del producto: llega hasta producto + flete', async () => {
      const t = setup()
      const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 1390000, freeShipping: false }))
      await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService, quoteShipping)
        .execute({ ...t.base, codDepositCents: t.product.price * 10 })

      expect(t.create).toHaveBeenCalledWith(expect.objectContaining({
        codDepositAmount: t.product.price + 1390000, codShippingDue: 1390000,
      }))
    })

    it('COD sin anticipo también guarda el flete que se paga al recibir', async () => {
      const t = setup()
      const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 1210000, freeShipping: false }))
      await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService, quoteShipping)
        .execute({ ...t.base, codDepositCents: 0 })

      expect(t.createPaidOrder).toHaveBeenCalledWith(expect.objectContaining({ codShippingDue: 1210000 }))
    })

    it('envío gratis o cotización fallida: codShippingDue queda sin definir y el anticipo se limita al producto', async () => {
      const free = setup()
      await new CreateOrder(free.orderRepo, free.productRepo, free.paymentService,
        makeQuoteShippingMock(ok({ quotedShippingTotal: 0, freeShipping: true })))
        .execute({ ...free.base, codDepositCents: free.product.price * 10 })
      expect(free.create).toHaveBeenCalledWith(expect.not.objectContaining({ codShippingDue: expect.anything() }))
      expect(free.create).toHaveBeenCalledWith(expect.objectContaining({ codDepositAmount: free.product.price }))

      const failed = setup()
      await new CreateOrder(failed.orderRepo, failed.productRepo, failed.paymentService,
        makeQuoteShippingMock(err(new AppError('INTERNAL_ERROR', 'Vendelo caído'))))
        .execute({ ...failed.base, codDepositCents: failed.product.price * 10 })
      expect(failed.create).toHaveBeenCalledWith(expect.not.objectContaining({ codShippingDue: expect.anything() }))
      expect(failed.create).toHaveBeenCalledWith(expect.objectContaining({ codDepositAmount: failed.product.price }))
    })

    it('retiro en tienda no cotiza flete COD', async () => {
      const t = setup()
      const quoteShipping = makeQuoteShippingMock(ok({ quotedShippingTotal: 1200000, freeShipping: false }))
      await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService, quoteShipping)
        .execute({ ...t.base, deliveryMethod: 'STORE_PICKUP', codDepositCents: 1500000 })

      expect(quoteShipping.execute).not.toHaveBeenCalled()
    })

    it('retiro en tienda queda exento: nace COD_CONFIRMED sin anticipo', async () => {
      const t = setup()
      const result = await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService)
        .execute({ ...t.base, deliveryMethod: 'STORE_PICKUP', codDepositCents: 1500000 })

      expect(result.ok).toBe(true)
      expect(t.createPaidOrder).toHaveBeenCalledTimes(1)
      expect(t.create).not.toHaveBeenCalled()
      expect(t.createTransaction).not.toHaveBeenCalled()
    })

    it('anticipo 0 o ausente mantiene el flujo COD sin anticipo', async () => {
      const t = setup()
      await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService)
        .execute({ ...t.base, codDepositCents: 0 })

      expect(t.createPaidOrder).toHaveBeenCalledTimes(1)
      expect(t.create).not.toHaveBeenCalled()
    })

    it('un pedido online ignora codDepositCents', async () => {
      const t = setup({ paymentProvider: 'WOMPI', status: 'PENDING' })
      await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService)
        .execute({ ...t.base, paymentProvider: 'WOMPI', codDepositCents: 1500000 })

      expect(t.create).toHaveBeenCalledWith(expect.not.objectContaining({ codDepositAmount: expect.anything() }))
    })

    it('PAYMENT_ERROR si Wompi falla al iniciar la transacción del anticipo', async () => {
      const t = setup()
      t.createTransaction.mockRejectedValue(new Error('boom'))
      const result = await new CreateOrder(t.orderRepo, t.productRepo, t.paymentService)
        .execute({ ...t.base, codDepositCents: 1500000 })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error.code).toBe('PAYMENT_ERROR')
    })
  })
})

describe('CreateOrder — descuento de kits/combos', () => {
  const A = makeProduct({ id: 'A', name: 'Pastillas', price: 100_000 })
  const B = makeProduct({ id: 'B', name: 'Bujía', price: 50_000 })
  const combo = {
    id: 'k1', name: 'Combo NS200', kind: 'COMBO' as const, discountCents: 20_000, isActive: true, deletedAt: null,
    items: [{ productId: 'A', quantity: 1 }, { productId: 'B', quantity: 2 }],
  }

  function setup(bundleSource?: { findBundlesForPricing: ReturnType<typeof vi.fn> }) {
    const productRepo = {
      findById: vi.fn().mockImplementation(async (id: string) => (id === 'A' ? A : id === 'B' ? B : null)),
    } as unknown as IProductRepository
    const create = vi.fn().mockImplementation(async (input) => makeOrder({ total: input.total }))
    const createPaidOrder = vi.fn().mockImplementation(async (input) => makeOrder({ total: input.total, paymentProvider: 'COD' }))
    const orderRepo = { create, createPaidOrder } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({ externalId: null, reference: 'r', amountInCents: 0, currency: 'COP' }),
    } as unknown as IPaymentService
    const useCase = new CreateOrder(orderRepo, productRepo, paymentService, undefined, undefined, bundleSource as never)
    return { useCase, create, createPaidOrder }
  }

  const base = {
    userId: 'user-1',
    items: [{ productId: 'A', quantity: 1 }, { productId: 'B', quantity: 2 }],
    shippingAddress: SHIPPING,
    buyer: { idType: 'CC' as const, idNumber: '1000123456' },
    paymentProvider: 'WOMPI' as const,
  }

  it('resta el descuento del combo completo con los datos de la BD', async () => {
    const source = { findBundlesForPricing: vi.fn().mockResolvedValue([combo]) }
    const { useCase, create } = setup(source)
    const r = await useCase.execute({ ...base, bundles: [{ kitId: 'k1', quantity: 1 }] })
    expect(r.ok).toBe(true)
    expect(source.findBundlesForPricing).toHaveBeenCalledWith(['k1'])
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      total: 200_000 - 20_000,
      bundleDiscountAmount: 20_000,
      bundles: [{ kitId: 'k1', name: 'Combo NS200', kind: 'COMBO', quantity: 1, discountPerUnit: 20_000 }],
    }))
  })

  it('no descuenta si el pedido no completa el combo', async () => {
    const { useCase, create } = setup({ findBundlesForPricing: vi.fn().mockResolvedValue([combo]) })
    await useCase.execute({ ...base, items: [{ productId: 'A', quantity: 1 }, { productId: 'B', quantity: 1 }], bundles: [{ kitId: 'k1', quantity: 1 }] })
    const input = create.mock.calls[0]![0]
    expect(input.total).toBe(150_000)
    expect(input.bundleDiscountAmount).toBeUndefined()
  })

  it('aplica también en contraentrega', async () => {
    const { useCase, createPaidOrder } = setup({ findBundlesForPricing: vi.fn().mockResolvedValue([combo]) })
    await useCase.execute({ ...base, paymentProvider: 'COD', bundles: [{ kitId: 'k1', quantity: 1 }] })
    expect(createPaidOrder).toHaveBeenCalledWith(expect.objectContaining({ total: 180_000, bundleDiscountAmount: 20_000 }))
  })

  it('el cupón recibe las unidades del combo como bundledQuantity (no se aplica sobre ellas)', async () => {
    const source = { findBundlesForPricing: vi.fn().mockResolvedValue([combo]) }
    const productRepo = {
      findById: vi.fn().mockImplementation(async (id: string) => (id === 'A' ? A : id === 'B' ? B : null)),
    } as unknown as IProductRepository
    const orderRepo = { create: vi.fn().mockImplementation(async (input) => makeOrder({ total: input.total })) } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({ externalId: null, reference: 'r', amountInCents: 0, currency: 'COP' }),
    } as unknown as IPaymentService
    const validateCoupon = {
      execute: vi.fn().mockResolvedValue(ok({ discount: 5_000, eligibleProductIds: ['A'], couponId: 'c1', restriction: 'NONE' })),
    } as unknown as ValidateCoupon
    const useCase = new CreateOrder(orderRepo, productRepo, paymentService, undefined, validateCoupon, source as never)

    // 2 × A y 2 × B; el combo (1 A + 2 B) cubre 1 A y 2 B → queda 1 A suelto
    await useCase.execute({
      ...base,
      items: [{ productId: 'A', quantity: 2 }, { productId: 'B', quantity: 2 }],
      bundles: [{ kitId: 'k1', quantity: 1 }],
      couponCode: 'PROMO',
    })

    const passed = (validateCoupon.execute as ReturnType<typeof vi.fn>).mock.calls[0]![0]
    expect(passed.items).toEqual([
      expect.objectContaining({ productId: 'A', quantity: 2, bundledQuantity: 1 }),
      expect.objectContaining({ productId: 'B', quantity: 2, bundledQuantity: 2 }),
    ])
  })

  it('sin bundles el cupón recibe bundledQuantity 0', async () => {
    const productRepo = {
      findById: vi.fn().mockImplementation(async (id: string) => (id === 'A' ? A : B)),
    } as unknown as IProductRepository
    const orderRepo = { create: vi.fn().mockImplementation(async (input) => makeOrder({ total: input.total })) } as unknown as IOrderRepository
    const paymentService = {
      createTransaction: vi.fn().mockResolvedValue({ externalId: null, reference: 'r', amountInCents: 0, currency: 'COP' }),
    } as unknown as IPaymentService
    const validateCoupon = {
      execute: vi.fn().mockResolvedValue(ok({ discount: 0, eligibleProductIds: [], couponId: 'c1', restriction: 'NONE' })),
    } as unknown as ValidateCoupon
    await new CreateOrder(orderRepo, productRepo, paymentService, undefined, validateCoupon).execute({ ...base, couponCode: 'PROMO' })
    const passed = (validateCoupon.execute as ReturnType<typeof vi.fn>).mock.calls[0]![0]
    expect(passed.items.every((i: { bundledQuantity: number }) => i.bundledQuantity === 0)).toBe(true)
  })

  it('sin bundles no consulta kits', async () => {
    const source = { findBundlesForPricing: vi.fn() }
    const { useCase, create } = setup(source)
    await useCase.execute(base)
    expect(source.findBundlesForPricing).not.toHaveBeenCalled()
    expect(create.mock.calls[0]![0].total).toBe(200_000)
  })

  it('con bundles pero sin fuente de kits falla en vez de cobrar distinto a lo mostrado', async () => {
    const { useCase } = setup()
    const r = await useCase.execute({ ...base, bundles: [{ kitId: 'k1', quantity: 1 }] })
    expect(!r.ok && r.error.code).toBe('INTERNAL_ERROR')
  })
})
