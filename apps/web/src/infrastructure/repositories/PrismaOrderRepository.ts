/**
 * Implementación de IOrderRepository usando Prisma 7 + PostgreSQL (Neon).
 *
 * La dirección de envío (shippingAddress) se almacena como JSON en PostgreSQL.
 * Al leer, se castea a ShippingAddress. Al escribir, a Prisma.InputJsonValue.
 * Prisma 7 no tiene conversión automática de tipos JSON — el cast es explícito y necesario.
 */
import {
  prisma,
  Prisma,
  type OrderModel as PrismaOrder,
  type OrderItemModel as PrismaItem,
  type PaymentModel as PrismaPayment,
} from '@h2r/database'
import {
  IOrderRepository,
  CreateOrderInput,
  PaymentTransitionResult,
  ActiveVendeloOrder,
  Order,
  OrderStatus,
  ShipmentStatus,
  OrderItem,
  Payment,
  ShippingAddress,
  BuyerIdType,
  PaymentProvider,
  PaymentStatus,
  DeliveryMethod,
  CustomerIdentity,
  AppError,
} from '@h2r/domain'

/** Rango del gráfico de ingresos del dashboard admin — ver `getRevenueSeries`. */
export type RevenueRange = '2w' | '1m' | '3m' | 'all'

/** Mapea un ítem de Prisma a la entidad de dominio OrderItem */
function toDomainItem(i: PrismaItem): OrderItem {
  return {
    id: i.id,
    orderId: i.orderId,
    productId: i.productId,
    quantity: i.quantity,
    priceAtPurchase: i.priceAtPurchase, // centavos COP capturados al crear el pedido
    compareAtPriceAtPurchase: i.compareAtPriceAtPurchase,
  }
}

/** Mapea un pago de Prisma a la entidad de dominio Payment */
function toDomainPayment(p: PrismaPayment): Payment {
  return {
    id: p.id,
    orderId: p.orderId,
    provider: p.provider as PaymentProvider,
    externalId: p.externalId,
    status: p.status as PaymentStatus,
    amount: p.amount,
    createdAt: p.createdAt,
  }
}

/**
 * Mapea un pedido de Prisma (con ítems y pago incluidos) a la entidad de dominio Order.
 * El cast `as unknown as ShippingAddress` es necesario porque Prisma modela
 * los campos JSON como `JsonValue`, no como el tipo de dominio específico.
 */
function toDomain(
  o: PrismaOrder & { items?: PrismaItem[]; payment?: PrismaPayment | null },
): Order {
  return {
    id: o.id,
    userId: o.userId,
    contactEmail: o.contactEmail,
    buyerIdKey: o.buyerIdKey,
    status: o.status as OrderStatus,
    total: o.total,
    shippingAddress: o.shippingAddress as unknown as ShippingAddress,
    deliveryMethod: o.deliveryMethod as DeliveryMethod,
    buyer: {
      idType: o.buyerIdType as BuyerIdType,
      idNumber: o.buyerIdNumber,
      businessName: o.buyerBusinessName ?? undefined,
    },
    paymentProvider: o.paymentProvider as PaymentProvider,
    codDepositAmount: o.codDepositAmount,
    codShippingDue: o.codShippingDue,
    bundleDiscountAmount: o.bundleDiscountAmount ?? 0,
    shippingTotal: o.shippingTotal,
    createdAt: o.createdAt,
    items: o.items?.map(toDomainItem),
    payment: o.payment ? toDomainPayment(o.payment) : undefined,
  }
}

/** Nested create del uso de cupón — ver CreateOrderInput.couponRedemption. */
function couponRedemptionCreate(input: CreateOrderInput, status: 'RESERVED' | 'CONFIRMED') {
  if (!input.couponRedemption) return undefined
  const { couponId, enforceUnique } = input.couponRedemption
  return {
    create: {
      couponId,
      userId: input.userId,
      buyerIdKey: input.buyerIdKey,
      status,
      activeUniqueKey: enforceUnique && input.buyerIdKey ? `${couponId}:${input.buyerIdKey}` : null,
    },
  }
}

/** Único @unique que puede chocar al crear un pedido: CouponRedemption.activeUniqueKey. */
function rethrowCouponConflict(e: unknown): never {
  if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2002') {
    throw new AppError('VALIDATION_ERROR', 'Ya utilizaste este cupón', e)
  }
  throw e
}

/** Implementación de acceso a datos de pedidos con Prisma */
export class PrismaOrderRepository implements IOrderRepository {

  /** Busca un pedido por su ID, incluyendo ítems y pago (necesario para webhooks) */
  async findById(id: string): Promise<Order | null> {
    const o = await prisma.order.findUnique({
      where: { id },
      include: { items: true, payment: true },
    })
    return o ? toDomain(o) : null
  }

  /** Retorna todos los pedidos de un usuario ordenados por fecha descendente */
  async findByUserId(userId: string): Promise<Order[]> {
    const orders = await prisma.order.findMany({
      where: { userId },
      include: { items: true, payment: true },
      orderBy: { createdAt: 'desc' },
    })
    return orders.map(toDomain)
  }

  /**
   * Lista pedidos con filtros opcionales para el panel admin.
   * Soporta filtro por estado y paginación.
   */
  async findAll(filters?: { status?: OrderStatus; page?: number; limit?: number }): Promise<Order[]> {
    const page = filters?.page ?? 1
    const limit = filters?.limit ?? 20
    const skip = (page - 1) * limit

    const orders = await prisma.order.findMany({
      where: filters?.status ? { status: filters.status } : undefined,
      include: { items: true, payment: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    })
    return orders.map(toDomain)
  }

  /** Cuenta pedidos que matchean los mismos filtros que `findAll`, sin paginar. */
  async countAll(filters?: { status?: OrderStatus }): Promise<number> {
    return prisma.order.count({
      where: filters?.status ? { status: filters.status } : undefined,
    })
  }

  /**
   * Crea un pedido con sus ítems y el registro de pago en una sola transacción de Prisma.
   * El pago se crea con estado PENDING — se actualiza mediante webhook cuando la pasarela confirma.
   * La dirección de envío se serializa a JSON con el cast necesario para Prisma 7.
   */
  async create(input: CreateOrderInput): Promise<Order> {
    const o = await prisma.order.create({
      data: {
        userId: input.userId,
        contactEmail: input.contactEmail,
        buyerIdKey: input.buyerIdKey,
        total: input.total,
        // Anticipo COD: el pedido espera el anticipo y su único Payment es ese cobro Wompi.
        ...(input.codDepositAmount
          ? { status: 'AWAITING_DEPOSIT' as const, codDepositAmount: input.codDepositAmount }
          : {}),
        // Cast necesario: ShippingAddress → Prisma.InputJsonValue (tipo opaco de Prisma para JSON)
        shippingAddress: input.shippingAddress as unknown as Prisma.InputJsonValue,
        deliveryMethod: input.deliveryMethod,
        buyerIdType: input.buyer.idType,
        buyerIdNumber: input.buyer.idNumber,
        buyerBusinessName: input.buyer.businessName ?? null,
        paymentProvider: input.paymentProvider,
        shippingTotal: input.shippingTotal,
        codShippingDue: input.codShippingDue ?? 0,
        bundleDiscountAmount: input.bundleDiscountAmount ?? 0,
        ...(input.bundles?.length ? { bundles: input.bundles as unknown as Prisma.InputJsonValue } : {}),
        items: {
          create: input.items, // { productId, quantity, priceAtPurchase }[]
        },
        payment: {
          create: {
            provider: input.codDepositAmount ? 'WOMPI' : input.paymentProvider,
            amount: input.codDepositAmount || input.total,
            // externalId queda null hasta que la pasarela confirme via webhook
          },
        },
        couponCode: input.couponCode ?? null,
        discountAmount: input.discountAmount ?? 0,
        couponRedemption: couponRedemptionCreate(input, 'RESERVED'),
      },
      include: { items: true, payment: true },
    }).catch(rethrowCouponConflict)
    return toDomain(o)
  }

  /**
   * Crea un pedido COD ya confirmado (PAID + Payment APPROVED + stock descontado),
   * sin esperar ningún webhook de pasarela — ver IOrderRepository.createPaidOrder.
   */
  async createPaidOrder(input: CreateOrderInput): Promise<Order> {
    const o = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          userId: input.userId,
          contactEmail: input.contactEmail,
          buyerIdKey: input.buyerIdKey,
          status: 'COD_CONFIRMED',
          total: input.total,
          shippingAddress: input.shippingAddress as unknown as Prisma.InputJsonValue,
          deliveryMethod: input.deliveryMethod,
          buyerIdType: input.buyer.idType,
          buyerIdNumber: input.buyer.idNumber,
          buyerBusinessName: input.buyer.businessName ?? null,
          paymentProvider: input.paymentProvider,
          shippingTotal: input.shippingTotal,
          codShippingDue: input.codShippingDue ?? 0,
          bundleDiscountAmount: input.bundleDiscountAmount ?? 0,
          ...(input.bundles?.length ? { bundles: input.bundles as unknown as Prisma.InputJsonValue } : {}),
          items: { create: input.items },
          payment: {
            create: { provider: input.paymentProvider, amount: input.total, status: 'APPROVED' },
          },
          couponCode: input.couponCode ?? null,
          discountAmount: input.discountAmount ?? 0,
          couponRedemption: couponRedemptionCreate(input, 'CONFIRMED'),
        },
        include: { items: true, payment: true },
      })

      for (const { productId, quantity } of input.items) {
        await tx.product.update({
          where: { id: productId },
          data: { stock: { decrement: quantity }, soldCount: { increment: quantity } },
        })
      }

      return created
    }).catch(rethrowCouponConflict)
    return toDomain(o)
  }

  /** Restaura el stock de cada ítem del pedido — ver IOrderRepository.restockItems. */
  async restockItems(orderId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const items = await tx.orderItem.findMany({ where: { orderId } })
      for (const { productId, quantity } of items) {
        await tx.product.update({
          where: { id: productId },
          data: { stock: { increment: quantity }, soldCount: { decrement: quantity } },
        })
      }
    })
  }

  /** Actualiza el estado del pedido (PENDING → PAID → SHIPPED → DELIVERED, o CANCELLED) */
  async updateStatus(id: string, status: OrderStatus): Promise<void> {
    if (status !== 'CANCELLED') {
      await prisma.order.update({ where: { id }, data: { status } })
      return
    }
    // Pedido cancelado: libera el uso de cupón para que el cliente pueda volver a usarlo.
    await prisma.$transaction([
      prisma.order.update({ where: { id }, data: { status } }),
      prisma.couponRedemption.updateMany({
        where: { orderId: id, status: { not: 'RELEASED' } },
        data: { status: 'RELEASED', activeUniqueKey: null },
      }),
    ])
  }

  /**
   * Registra el ID de transacción externo en el Payment.
   * Se llama desde ConfirmPayment cuando llega el webhook de la pasarela.
   */
  async updatePaymentExternalId(orderId: string, externalId: string): Promise<void> {
    await prisma.payment.update({
      where: { orderId },
      data: { externalId },
    })
  }

  /**
   * Transición atómica PENDING → orderStatus con actualización consistente de Payment.
   *
   * La operación usa `updateMany` con `status: 'PENDING'` como condición, de modo que
   * solo el primer webhook que llegue aplica el cambio. Los reintentos posteriores
   * reciben `applied: false` (idempotencia real a nivel de BD, sin race con findById).
   *
   * Se envuelve en `$transaction` para que Order y Payment queden siempre en sincronía.
   */
  async transitionFromPending(
    orderId: string,
    to: {
      orderStatus: OrderStatus
      paymentStatus: PaymentStatus
      externalId: string
      from?: OrderStatus
      stockDecrements?: Array<{ productId: string; quantity: number }>
    },
  ): Promise<PaymentTransitionResult> {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: orderId, status: to.from ?? 'PENDING' },
        data: { status: to.orderStatus },
      })
      if (updated.count === 0) {
        return { applied: false }
      }
      await tx.payment.update({
        where: { orderId },
        data: { status: to.paymentStatus, externalId: to.externalId },
      })
      if (to.orderStatus === 'PAID' || to.orderStatus === 'COD_CONFIRMED') {
        await tx.couponRedemption.updateMany({
          where: { orderId, status: 'RESERVED' },
          data: { status: 'CONFIRMED' },
        })
      } else if (to.orderStatus === 'CANCELLED') {
        await tx.couponRedemption.updateMany({
          where: { orderId, status: { not: 'RELEASED' } },
          data: { status: 'RELEASED', activeUniqueKey: null },
        })
      }
      return { applied: true }
    })
  }

  /**
   * Calcula los ingresos del día actual (pedidos ya confirmados: cualquier status
   * salvo PENDING/CANCELLED — un pedido sigue "pagado" al pasar a SHIPPED/DELIVERED).
   * Retorna el total en centavos COP. Usado en el dashboard admin.
   */
  async getTodayRevenue(): Promise<number> {
    const today = new Date()
    today.setHours(0, 0, 0, 0) // inicio del día local

    const result = await prisma.order.aggregate({
      where: {
        status: { notIn: ['PENDING', 'AWAITING_DEPOSIT', 'CANCELLED'] },
        createdAt: { gte: today },
      },
      _sum: { total: true },
    })
    return result._sum.total ?? 0
  }

  /** Cuenta pedidos con status PENDING (sin pago confirmado). Para alertas en dashboard. */
  async getPendingCount(): Promise<number> {
    return prisma.order.count({ where: { status: 'PENDING' } })
  }

  /** Ingresos del mes en curso (pedidos confirmados desde el día 1 del mes, ver getTodayRevenue). */
  async getMonthRevenue(): Promise<number> {
    const firstDay = new Date()
    firstDay.setDate(1)
    firstDay.setHours(0, 0, 0, 0)

    const result = await prisma.order.aggregate({
      where: { status: { notIn: ['PENDING', 'AWAITING_DEPOSIT', 'CANCELLED'] }, createdAt: { gte: firstDay } },
      _sum: { total: true },
    })
    return result._sum.total ?? 0
  }

  /**
   * Serie de ingresos para el gráfico del dashboard, con granularidad adaptada al rango
   * para que el gráfico se mantenga legible:
   *  - '2w' / '1m' → bucket diario (14 / 30 puntos).
   *  - '3m'        → bucket semanal (~13 puntos, semana inicia en lunes).
   *  - 'all'       → bucket mensual, desde el mes del primer pedido hasta hoy.
   * Los buckets sin pedidos se rellenan en 0 para que el área del gráfico no se corte.
   * La agrupación se hace en JS para evitar dependencia de timezone en SQL.
   */
  async getRevenueSeries(range: RevenueRange): Promise<Array<{ label: string; total: number }>> {
    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
    const now = new Date()
    const todayStart = new Date(now)
    todayStart.setHours(0, 0, 0, 0)

    if (range === 'all') {
      const earliest = await prisma.order.aggregate({
        where: { status: { notIn: ['PENDING', 'AWAITING_DEPOSIT', 'CANCELLED'] } },
        _min: { createdAt: true },
      })
      const firstOrderDate = earliest._min.createdAt
      if (!firstOrderDate) return []

      const orders = await prisma.order.findMany({
        where: { status: { notIn: ['PENDING', 'AWAITING_DEPOSIT', 'CANCELLED'] } },
        select: { total: true, createdAt: true },
      })

      const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
      const firstMonth = monthStart(firstOrderDate)
      const lastMonth = monthStart(now)
      const buckets = new Map<string, { label: string; total: number }>()
      for (const d = new Date(firstMonth); d <= lastMonth; d.setMonth(d.getMonth() + 1)) {
        buckets.set(`${d.getFullYear()}-${d.getMonth()}`, {
          label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
          total: 0,
        })
      }
      for (const o of orders) {
        const bucket = buckets.get(`${o.createdAt.getFullYear()}-${o.createdAt.getMonth()}`)
        if (bucket) bucket.total += o.total
      }
      return Array.from(buckets.values())
    }

    const RANGE_DAYS: Record<Exclude<RevenueRange, 'all'>, number> = { '2w': 14, '1m': 30, '3m': 91 }
    const days = RANGE_DAYS[range]
    const since = new Date(todayStart)
    since.setDate(since.getDate() - (days - 1))

    const orders = await prisma.order.findMany({
      where: { status: { notIn: ['PENDING', 'AWAITING_DEPOSIT', 'CANCELLED'] }, createdAt: { gte: since } },
      select: { total: true, createdAt: true },
    })

    if (range !== '3m') {
      // Bucket diario
      const buckets = new Map<string, { label: string; total: number }>()
      for (let i = 0; i < days; i++) {
        const d = new Date(since)
        d.setDate(since.getDate() + i)
        buckets.set(d.toDateString(), { label: `${d.getDate()} ${monthNames[d.getMonth()]}`, total: 0 })
      }
      for (const o of orders) {
        const bucket = buckets.get(o.createdAt.toDateString())
        if (bucket) bucket.total += o.total
      }
      return Array.from(buckets.values())
    }

    // Bucket semanal (3m) — semana inicia en lunes
    const weekStart = (d: Date) => {
      const day = d.getDay() // 0 = domingo
      const diff = (day === 0 ? -6 : 1) - day
      const monday = new Date(d)
      monday.setDate(d.getDate() + diff)
      monday.setHours(0, 0, 0, 0)
      return monday
    }
    const firstWeek = weekStart(since)
    const lastWeek = weekStart(todayStart)
    const buckets = new Map<string, { label: string; total: number }>()
    for (const d = new Date(firstWeek); d <= lastWeek; d.setDate(d.getDate() + 7)) {
      buckets.set(d.toDateString(), { label: `${d.getDate()} ${monthNames[d.getMonth()]}`, total: 0 })
    }
    for (const o of orders) {
      const bucket = buckets.get(weekStart(o.createdAt).toDateString())
      if (bucket) bucket.total += o.total
    }
    return Array.from(buckets.values())
  }

  /** Total de pedidos en la plataforma (todos los estados). */
  async getTotalCount(): Promise<number> {
    return prisma.order.count()
  }

  async findVendeloOrderIdsBatch(
    orderIds: string[],
  ): Promise<Array<{ id: string; vendeloOrderId: string | null }>> {
    const rows = await prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, vendeloOrderId: true },
    })
    return rows.map((r) => ({ id: r.id, vendeloOrderId: r.vendeloOrderId }))
  }

  async hasApprovedOrders(customer: CustomerIdentity): Promise<boolean> {
    const or: Array<{ userId: string } | { buyerIdKey: string }> = []
    if (customer.userId) or.push({ userId: customer.userId })
    if (customer.buyerIdKey) or.push({ buyerIdKey: customer.buyerIdKey })
    if (or.length === 0) return false
    const row = await prisma.order.findFirst({
      where: { OR: or, status: { in: ['PAID', 'COD_CONFIRMED', 'SHIPPED', 'DELIVERED'] } },
      select: { id: true },
    })
    return row !== null
  }

  async findActiveVendeloOrders(limit: number): Promise<ActiveVendeloOrder[]> {
    const rows = await prisma.order.findMany({
      where: {
        vendeloOrderId: { not: null },
        status: { notIn: ['DELIVERED', 'CANCELLED'] },
        OR: [
          { shipment: null },
          { shipment: { status: { notIn: ['DELIVERED', 'RETURNED', 'CANCELLED'] } } },
        ],
      },
      select: {
        id: true,
        vendeloOrderId: true,
        shipment: { select: { status: true, updatedAt: true } },
      },
      orderBy: { shipment: { updatedAt: 'asc' } },
      take: limit,
    })

    return rows
      .filter((r): r is typeof r & { vendeloOrderId: string } => r.vendeloOrderId !== null)
      .map((r) => ({
        orderId: r.id,
        vendeloOrderId: r.vendeloOrderId,
        currentShipmentStatus: (r.shipment?.status as ShipmentStatus | undefined) ?? null,
      }))
  }
}
