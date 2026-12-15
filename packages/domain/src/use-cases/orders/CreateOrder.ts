import { IOrderRepository, CreateOrderInput } from '@/domain/repositories/IOrderRepository'
import { IProductRepository } from '@/domain/repositories/IProductRepository'
import type { IBundlePricingSource } from '@/domain/repositories/IKitRepository'
import { computeBundleDiscount, type AppliedBundle, type BundleRequest } from '@/domain/entities/Kit'
import { IPaymentService, PaymentResult } from '@/domain/services/IPaymentService'
import { Order, ShippingAddress, BuyerInfo, PaymentProvider, DeliveryMethod, normalizeBuyerIdKey } from '@/domain/entities/Order'
import { couponRequiresUniqueRedemption } from '@/domain/entities/Coupon'
import { QuoteShipping } from '@/domain/use-cases/shipping/QuoteShipping'
import { ValidateCoupon } from '@/domain/use-cases/coupons/ValidateCoupon'
import { Result, ok, err, AppError } from '@/domain/shared/Result'

export interface CreateOrderUseCaseInput {
  /** null = compra como invitado (guest checkout, README §22.4). */
  userId: string | null
  /**
   * Email de contacto. Obligatorio para invitados; para usuarios el caller pasa el email
   * de la cuenta. Destino de todos los correos del pedido.
   */
  contactEmail?: string
  // Intencionalmente sin `price`: el precio siempre se lee de la BD en el use case
  // para prevenir manipulación de precios desde el cliente.
  items: Array<{ productId: string; quantity: number }>
  /**
   * Kits/combos que el cliente agregó desde la tienda (README §35.3). Solo se confía en el
   * id y la cantidad: el descuento sale de la BD y solo aplica si `items` completa el kit.
   */
  bundles?: BundleRequest[]
  shippingAddress: ShippingAddress
  buyer: BuyerInfo
  paymentProvider: PaymentProvider
  /**
   * Método de entrega elegido en el checkout. STORE_PICKUP fuerza shippingTotal=0
   * y nunca cotiza con Vendelo, sin importar chargeShippingOnline. Default
   * (undefined) = HOME_DELIVERY (comportamiento legado).
   */
  deliveryMethod?: DeliveryMethod
  /**
   * true = si el pedido es online (WOMPI/MERCADO_PAGO), cotizar el flete y sumarlo
   * al monto cobrado por la pasarela. Lo calcula el caller (orders.controller.ts)
   * a partir de Settings.SHIPPING_ONLINE_ENABLED — no es una elección del cliente.
   * Ignorado para paymentProvider 'COD' (el flete de COD nunca se cobra en línea).
   */
  chargeShippingOnline?: boolean
  /**
   * Tope defensivo en centavos COP para el flete a cobrar en línea — protege al
   * cliente de una cotización de Vendelo anormalmente alta. Ignorado si
   * chargeShippingOnline es false/undefined. El paquete domain no lee env vars;
   * el caller (NestJS) lo resuelve y lo pasa acá.
   */
  maxShippingChargeCents?: number
  /** Código del cupón a aplicar. Si no se valida correctamente, la orden no se crea. */
  couponCode?: string
  /**
   * Anticipo pre-envío (centavos COP) que el caller resolvió desde Settings. Solo aplica a COD con
   * entrega a domicilio (el retiro en tienda está exento). Se limita a producto + flete COD.
   * 0/undefined = sin anticipo (el pedido COD nace COD_CONFIRMED).
   */
  codDepositCents?: number
}

export interface CreateOrderOutput {
  order: Order
  payment: PaymentResult | null
  /**
   * true = se pidió cobrar el flete en línea (chargeShippingOnline) pero no se pudo
   * cotizar (dirección incompleta, QuoteShipping falló, o no había collaborator
   * inyectado) — el pedido se creó igual con shippingTotal 0 (el negocio absorbe
   * el flete, igual que el comportamiento legado). El caller debe loguearlo.
   */
  shippingQuoteFallback: boolean
}

/**
 * Use case: Crear un pedido y preparar el pago.
 *
 * Flujo para pasarelas online (WOMPI/MERCADO_PAGO):
 *   1. Para cada ítem: validar cantidad > 0, buscar el producto, verificar que esté activo,
 *      verificar que haya stock suficiente.
 *   2. Calcular el subtotal de productos sumando precio × cantidad de cada ítem y restar el
 *      descuento de los kits/combos completos (computeBundleDiscount, con datos de la BD).
 *   3. Si chargeShippingOnline: cotizar el flete (delegando a QuoteShipping, que ya
 *      resuelve peso/dimensiones reales y el umbral de envío gratis) y sumarlo al total
 *      — así Wompi/MercadoPago cobran producto + flete en un solo cargo. Cualquier falla
 *      al cotizar degrada a shippingTotal 0 (nunca bloquea el checkout).
 *   4. Crear la orden en la BD con estado PENDING.
 *   5. Llamar a la pasarela de pago para preparar la transacción — ya lee `order.total`
 *      (que incluye el flete si aplica), sin necesidad de tocar WompiService/MercadoPagoService.
 *   6. Retornar el pedido + los datos de la transacción (referencia, firma, etc.)
 *
 * IMPORTANTE: El stock NO se descuenta aquí para pagos online. Se descuenta en
 * ConfirmPayment cuando el webhook de la pasarela confirma que el pago fue APPROVED.
 * Razón: si se descontase aquí y el cliente abandona el pago, el stock quedaría
 * reducido incorrectamente.
 *
 * Flujo para COD con anticipo (codDepositCents > 0, entrega a domicilio): el pedido nace
 * AWAITING_DEPOSIT, sin stock descontado, y `payment` trae los datos del widget Wompi por el
 * anticipo. Sin anticipo se aplica el flujo siguiente.
 *
 * Flujo para COD (pago contra entrega):
 *   No hay pasarela ni webhook que confirme el pago — el pedido se confirma al
 *   crearse. Se inserta directamente con estado PAID y el stock se descuenta en
 *   la misma transacción (`createPaidOrder`), evitando que el pedido quede
 *   colgado en PENDING (sujeto al cleanup de pedidos abandonados). `payment` en
 *   el output es `null`: no hay datos de transacción de pasarela que devolver.
 *   El flete de COD nunca se cobra en línea (Vendelo lo recauda en efectivo
 *   directamente al entregar) — shippingTotal siempre queda en 0.
 *
 * Este use case recibe las dependencias como parámetros del constructor
 * (inyección de dependencias), lo que facilita las pruebas unitarias con mocks.
 * `quoteShipping` es opcional para no romper instanciaciones existentes de 3
 * argumentos que no necesitan cobrar flete en línea.
 */
export class CreateOrder {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly productRepo: IProductRepository,
    private readonly paymentService: IPaymentService,
    private readonly quoteShipping?: QuoteShipping,
    private readonly validateCoupon?: ValidateCoupon,
    private readonly bundleSource?: IBundlePricingSource,
  ) {}

  async execute(input: CreateOrderUseCaseInput): Promise<Result<CreateOrderOutput>> {
    const contactEmail = input.contactEmail?.trim().toLowerCase() ?? ''
    if (input.userId === null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      return err(new AppError('VALIDATION_ERROR', 'Ingresa un correo electrónico válido para recibir la confirmación'))
    }
    const buyerIdKey = normalizeBuyerIdKey(input.buyer.idType, input.buyer.idNumber)
    if (!buyerIdKey) {
      return err(new AppError('VALIDATION_ERROR', 'Ingresa un número de documento válido'))
    }

    // 1. Validar stock y calcular el subtotal de productos
    const resolvedItems: Array<{
      productId: string
      quantity: number
      priceAtPurchase: number
      compareAtPriceAtPurchase: number | null
      /** Solo para validación de cupón — se elimina antes de persistir. */
      _categoryId: string
      _parentCategoryId: string | null
    }> = []

    let productSubtotal = 0

    for (const item of input.items) {
      if (item.quantity <= 0) {
        return err(new AppError('VALIDATION_ERROR', 'La cantidad debe ser mayor a 0'))
      }

      const found = await this.productRepo.findById(item.productId)

      if (!found) {
        return err(new AppError('NOT_FOUND', `Producto "${item.productId}" no encontrado`))
      }
      if (!found.isActive) {
        return err(new AppError('VALIDATION_ERROR', `Producto "${found.name}" no está disponible`))
      }
      if (found.stock < item.quantity) {
        return err(
          new AppError(
            'STOCK_UNAVAILABLE',
            `Stock insuficiente para "${found.name}". Disponible: ${found.stock}`,
          ),
        )
      }

      resolvedItems.push({
        productId: found.id,
        quantity: item.quantity,
        priceAtPurchase: found.price,
        compareAtPriceAtPurchase: found.compareAtPrice != null && found.compareAtPrice > found.price
          ? found.compareAtPrice
          : null,
        // Guardamos categoryId y parentCategoryId para la validación de cupón.
        // No forman parte de CreateOrderInput — son solo datos de trabajo locales.
        _categoryId: found.categoryId,
        _parentCategoryId: found.parentCategoryId ?? null,
      })
      productSubtotal += found.price * item.quantity
    }

    // 1b. Descuento de kits/combos completos. Ids y cantidades vienen del cliente; el descuento
    // y los productos de cada kit, de la BD. Se acumula con el cupón (ambos se restan del total).
    let bundleDiscountAmount = 0
    let appliedBundles: AppliedBundle[] = []
    // Unidades dentro de un kit/combo: ya llevan descuento, el cupón no las toca.
    let bundledUnits: Record<string, number> = {}
    const bundleRequests = (input.bundles ?? []).filter((b) => b.kitId && b.quantity > 0)
    if (bundleRequests.length > 0) {
      if (!this.bundleSource) {
        return err(new AppError('INTERNAL_ERROR', 'Descuento de kits no disponible'))
      }
      const definitions = await this.bundleSource.findBundlesForPricing([...new Set(bundleRequests.map((b) => b.kitId))])
      const bundleResult = computeBundleDiscount(
        resolvedItems.map((i) => ({ productId: i.productId, quantity: i.quantity, price: i.priceAtPurchase })),
        bundleRequests,
        definitions,
      )
      bundleDiscountAmount = Math.min(bundleResult.discountTotal, productSubtotal)
      appliedBundles = bundleResult.applied
      bundledUnits = bundleResult.bundledUnits
    }

    // 2. Validar y aplicar cupón si se proporcionó uno.
    let discountAmount = 0
    let couponRedemption: CreateOrderInput['couponRedemption']
    if (input.couponCode) {
      if (input.paymentProvider !== 'WOMPI') {
        return err(new AppError('VALIDATION_ERROR', 'Los cupones solo aplican para pagos con tarjeta (Wompi)'))
      }
      if (!this.validateCoupon) {
        return err(new AppError('INTERNAL_ERROR', 'Validación de cupón no disponible'))
      }
      const couponResult = await this.validateCoupon.execute({
        code: input.couponCode,
        userId: input.userId,
        buyerIdKey,
        items: resolvedItems.map(item => ({
          productId: item.productId,
          categoryId: item._categoryId,
          parentCategoryId: item._parentCategoryId,
          price: item.priceAtPurchase,
          quantity: item.quantity,
          bundledQuantity: bundledUnits[item.productId] ?? 0,
        })),
      })
      if (!couponResult.ok) return couponResult
      discountAmount = couponResult.value.discount
      couponRedemption = {
        couponId: couponResult.value.couponId,
        enforceUnique: couponRequiresUniqueRedemption(couponResult.value.restriction),
      }
    }

    // 3. Cotizar el flete si corresponde, sumarlo al total cobrado en línea.
    // Cualquier motivo de no poder cotizar degrada a shippingTotal 0 en vez de
    // bloquear el checkout (el negocio absorbe el flete, comportamiento legado).
    // Retiro en tienda: el flete siempre es $0, sin importar chargeShippingOnline.
    let shippingTotal = 0
    let shippingQuoteFallback = false

    if (
      input.deliveryMethod !== 'STORE_PICKUP'
      && input.chargeShippingOnline
      && input.paymentProvider !== 'COD'
    ) {
      const cityCode = input.shippingAddress.cityCode
      const subdivisionCode = input.shippingAddress.subdivisionCode

      if (!cityCode || !subdivisionCode || !this.quoteShipping) {
        shippingQuoteFallback = true
      } else {
        const quoteResult = await this.quoteShipping.execute({
          shippingCityCode: cityCode,
          shippingSubdivisionCode: subdivisionCode,
          items: input.items,
          paymentMethod: 'EXTERNAL_PAYMENT',
        })

        if (!quoteResult.ok) {
          shippingQuoteFallback = true
        } else if (!quoteResult.value.freeShipping) {
          const quoted = quoteResult.value.quotedShippingTotal
          shippingTotal = input.maxShippingChargeCents !== undefined
            ? Math.min(quoted, input.maxShippingChargeCents)
            : quoted
        }
        // freeShipping true → shippingTotal queda en 0, correctamente (no es fallback)
      }
    }

    // 3b. COD a domicilio: el flete no se cobra en línea ni entra a `total`, pero el cliente lo paga a la
    // transportadora al recibir. Se cotiza (método COD) y se guarda en codShippingDue para que el tope del
    // anticipo y el saldo se calculen sobre producto + flete. Si no se puede cotizar, queda en 0.
    let codShippingDue = 0
    if (
      input.paymentProvider === 'COD'
      && (input.deliveryMethod ?? 'HOME_DELIVERY') === 'HOME_DELIVERY'
      && this.quoteShipping
      && input.shippingAddress.cityCode
      && input.shippingAddress.subdivisionCode
    ) {
      const codQuote = await this.quoteShipping.execute({
        shippingCityCode: input.shippingAddress.cityCode,
        shippingSubdivisionCode: input.shippingAddress.subdivisionCode,
        items: input.items,
        paymentMethod: 'COD',
      })
      if (codQuote.ok && !codQuote.value.freeShipping) {
        const quoted = codQuote.value.quotedShippingTotal
        codShippingDue = input.maxShippingChargeCents !== undefined
          ? Math.min(quoted, input.maxShippingChargeCents)
          : quoted
      }
    }

    const total = Math.max(0, productSubtotal - bundleDiscountAmount - discountAmount + shippingTotal)

    const createInput: CreateOrderInput = {
      userId: input.userId,
      contactEmail,
      buyerIdKey,
      items: resolvedItems.map(({ _categoryId: _c, _parentCategoryId: _p, ...item }) => item),
      shippingAddress: input.shippingAddress,
      buyer: input.buyer,
      paymentProvider: input.paymentProvider,
      deliveryMethod: input.deliveryMethod ?? 'HOME_DELIVERY',
      shippingTotal,
      total,
      ...(codShippingDue > 0 ? { codShippingDue } : {}),
      couponCode: input.couponCode,
      discountAmount,
      couponRedemption,
      ...(bundleDiscountAmount > 0 ? { bundleDiscountAmount, bundles: appliedBundles } : {}),
    }

    // COD con anticipo: el pedido queda AWAITING_DEPOSIT y se cobra el anticipo por Wompi.
    // El stock se descuenta cuando el webhook aprueba el anticipo (ConfirmPayment).
    const codDepositAmount = input.paymentProvider === 'COD'
      && (input.deliveryMethod ?? 'HOME_DELIVERY') === 'HOME_DELIVERY'
      && (input.codDepositCents ?? 0) > 0
      ? Math.min(input.codDepositCents as number, total + codShippingDue)
      : 0

    if (codDepositAmount > 0) {
      let order: Order
      try {
        order = await this.orderRepo.create({ ...createInput, codDepositAmount })
      } catch (e) {
        if (e instanceof AppError) return err(e)
        return err(new AppError('INTERNAL_ERROR', 'Error al crear el pedido', e))
      }
      let paymentResult: PaymentResult
      try {
        // WompiService lee order.codDepositAmount: el cobro es el anticipo, no el total.
        paymentResult = await this.paymentService.createTransaction(order)
      } catch (e) {
        return err(new AppError('PAYMENT_ERROR', 'Error al iniciar el pago del anticipo', e))
      }
      return ok({ order, payment: paymentResult, shippingQuoteFallback: false })
    }

    // COD sin anticipo: no hay pasarela que esperar — el pedido se crea ya
    // COD_CONFIRMED y con el stock descontado en la misma transacción.
    if (input.paymentProvider === 'COD') {
      let order: Order
      try {
        order = await this.orderRepo.createPaidOrder(createInput)
      } catch (e) {
        // El repositorio lanza AppError cuando el uso del cupón choca con otro pedido concurrente.
        if (e instanceof AppError) return err(e)
        return err(new AppError('INTERNAL_ERROR', 'Error al crear el pedido', e))
      }
      return ok({ order, payment: null, shippingQuoteFallback: false })
    }

    // 4. Crear orden en DB con estado PENDING
    let order: Order
    try {
      order = await this.orderRepo.create(createInput)
    } catch (e) {
      if (e instanceof AppError) return err(e)
      return err(new AppError('INTERNAL_ERROR', 'Error al crear el pedido', e))
    }

    // 5. Iniciar transacción en la pasarela — lee order.total, que ya incluye
    // el flete cuando corresponde.
    let paymentResult: PaymentResult
    try {
      paymentResult = await this.paymentService.createTransaction(order)
    } catch (e) {
      return err(new AppError('PAYMENT_ERROR', 'Error al iniciar el pago', e))
    }

    return ok({ order, payment: paymentResult, shippingQuoteFallback })
  }
}
