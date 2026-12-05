import { describe, it, expect, vi, beforeEach } from 'vitest'

const create = vi.fn()
vi.mock('mercadopago', () => ({
  MercadoPagoConfig: vi.fn(),
  Preference: vi.fn().mockImplementation(function () { return { create } }),
  Payment: vi.fn(),
}))

import { MercadoPagoService } from '../infrastructure/services/MercadoPagoService'

const baseOrder = {
  id: 'o1', userId: null, contactEmail: 'a@b.co', status: 'PENDING', shippingTotal: 0,
  shippingAddress: {}, deliveryMethod: 'HOME_DELIVERY', buyer: { idType: 'CC', idNumber: '1' },
  paymentProvider: 'MERCADO_PAGO', createdAt: new Date(),
  items: [
    { id: 'i1', orderId: 'o1', productId: 'A', quantity: 1, priceAtPurchase: 10_000_000 },
    { id: 'i2', orderId: 'o1', productId: 'B', quantity: 2, priceAtPurchase: 5_000_000 },
  ],
}

describe('MercadoPagoService.createTransaction', () => {
  beforeEach(() => {
    create.mockReset()
    create.mockResolvedValue({ id: 'pref-1', init_point: 'https://mp/checkout' })
  })

  it('sin descuento envía una línea por producto', async () => {
    await new MercadoPagoService().createTransaction({ ...baseOrder, total: 20_000_000 } as never)
    const items = create.mock.calls[0][0].body.items
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ id: 'A', quantity: 1, unit_price: 100_000 })
  })

  it('con descuento de combo envía una sola línea por el total del pedido', async () => {
    await new MercadoPagoService().createTransaction({ ...baseOrder, total: 18_000_000, bundleDiscountAmount: 2_000_000 } as never)
    const items = create.mock.calls[0][0].body.items
    expect(items).toEqual([{ id: 'o1', title: 'Pedido H2R o1', quantity: 1, unit_price: 180_000, currency_id: 'COP' }])
  })
})
