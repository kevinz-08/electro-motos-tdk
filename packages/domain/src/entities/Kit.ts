import { fitsYear } from './Motorcycle'

/**
 * Kit de productos (docs/seo/plan-kits.md, Fase 4 ítem 8).
 *
 * Lo arma un administrador desde `/admin/kits`. NUNCA es un producto con stock
 * propio: su precio y su disponibilidad se calculan siempre en vivo a partir de
 * los productos que lo componen. Agregarlo al carrito expande sus ítems en
 * líneas normales — el checkout, el pago y el stock no saben que existen los
 * kits, así que no hay riesgo sobre ese flujo ya probado.
 */

export const MIN_KIT_ITEMS = 2
export const MAX_KIT_ITEMS = 8

/**
 * Presentación del kit en la tienda (README §35.3). Comparten tablas, precio,
 * disponibilidad y descuento en el carrito; solo cambian la ruta y el diseño.
 *   KIT   → productos que van juntos en un mismo trabajo (/kits).
 *   COMBO → productos para distintas partes de una misma moto (/combos).
 */
export type KitKind = 'KIT' | 'COMBO'
export const KIT_KINDS: readonly KitKind[] = ['KIT', 'COMBO']

/** Ruta pública de un kit según su tipo. */
export function kitPath(kind: KitKind, slug: string): string {
  return `${kind === 'COMBO' ? '/combos' : '/kits'}/${slug}`
}

/** Nombre en singular para textos ("kit" / "combo"). */
export function kitKindLabel(kind: KitKind): string {
  return kind === 'COMBO' ? 'combo' : 'kit'
}

/** Un producto dentro de un kit, con su cantidad. */
export interface KitItem {
  productId: string
  /** Entero >= 1. */
  quantity: number
  /** Posición en la tarjeta del kit (menor primero). */
  order: number
}

export interface Kit {
  id: string
  name: string
  slug: string
  description: string | null
  /** Centavos COP a descontar de la suma de los ítems. 0 = sin descuento. */
  discountCents: number
  /** Modelo de moto al que se asocia. Null = kit genérico (no depende de una moto). */
  modelId: string | null
  /** KIT o COMBO: ruta y diseño en la tienda. */
  kind: KitKind
  /** Imágenes opcionales (Cloudinary). Null = la tienda usa la foto del primer producto. */
  desktopImageUrl: string | null
  desktopImagePublicId: string | null
  mobileImageUrl: string | null
  mobileImagePublicId: string | null
  isActive: boolean
  createdAt: Date
  deletedAt: Date | null
  items: KitItem[]
}

// ── Precio ────────────────────────────────────────────────────────────────────

/**
 * Reglas del descuento: entero, 0 o positivo, y estrictamente menor que la suma
 * de los ítems — un kit nunca puede costar $0 ni negativo.
 * Espejo de `validateProductPricing` para `compareAtPrice`, pero al revés: aquí
 * el "precio ancla" es la suma (se tacha en la tarjeta) y el precio de venta es
 * la suma menos el descuento.
 */
export function validateKitPricing(itemsTotal: number, discountCents: number): string | null {
  if (!Number.isInteger(discountCents) || discountCents < 0) {
    return 'El descuento debe ser un entero mayor o igual a 0 (centavos COP)'
  }
  if (discountCents >= itemsTotal) {
    return 'El descuento debe ser menor que la suma de los productos del kit'
  }
  return null
}

/** Precio final del kit: suma de los ítems menos el descuento. Nunca se guarda; se calcula en cada lectura. */
export function computeKitPrice(itemsTotal: number, discountCents: number): number {
  return Math.max(0, itemsTotal - discountCents)
}

// ── Disponibilidad ───────────────────────────────────────────────────────────

/** Lo mínimo de un producto del kit para calcular cuántos kits se pueden armar hoy. */
export interface KitItemStock {
  quantity: number
  stock: number
  isActive: boolean
  deletedAt?: Date | string | null
}

/**
 * Cuántos kits completos se pueden armar hoy: el mínimo, entre todos los
 * ítems, de `floor(stock / quantity)`. Si algún producto está inactivo,
 * borrado, o `items` está vacío, la disponibilidad es 0 — un kit sin ítems no
 * es un kit vendible.
 */
export function computeKitAvailability(items: readonly KitItemStock[]): number {
  if (items.length === 0) return 0
  let min = Infinity
  for (const item of items) {
    if (!item.isActive || item.deletedAt) return 0
    min = Math.min(min, Math.floor(item.stock / item.quantity))
  }
  return Math.max(0, min)
}

/** Un kit solo se muestra si está activo, no borrado y se puede armar al menos una unidad. */
export function isKitVisible(kit: { isActive: boolean; deletedAt?: Date | string | null }, availableUnits: number): boolean {
  return kit.isActive && !kit.deletedAt && availableUnits > 0
}

// ── Compatibilidad con la moto del comprador ─────────────────────────────────

/** Modelo con compatibilidad verificada de UN producto del kit. */
export interface KitModelRef {
  brandSlug: string
  modelSlug: string
  yearFrom: number | null
  yearTo: number | null
}

export interface KitMotorcycle {
  brandSlug: string
  modelSlug: string
  year: number | null
}

/**
 * Igual criterio que la venta cruzada (`isCrossSellCompatible`): sin moto
 * elegida, o sin fitments verificados para ESE producto, se considera
 * compatible (no se afirma que no sirve). Se usa tanto para avisar en el
 * editor del admin como para decidir si se oculta un kit en la tienda.
 */
export function isKitItemCompatible(models: readonly KitModelRef[], moto: KitMotorcycle | null): boolean {
  if (!moto) return true
  if (models.length === 0) return true
  return models.some(
    (m) =>
      m.brandSlug === moto.brandSlug &&
      m.modelSlug === moto.modelSlug &&
      fitsYear({ yearFrom: m.yearFrom, yearTo: m.yearTo }, moto.year),
  )
}

// ── Descuento en el carrito y en el pedido ───────────────────────────────────

/** Lo que el carrito recuerda de un kit/combo agregado: cuál y cuántas veces. */
export interface BundleRequest {
  kitId: string
  quantity: number
}

/** Definición de un kit/combo para calcular su descuento (de la BD en el servidor; del carrito en la tienda). */
export interface BundleDefinition {
  id: string
  name: string
  kind: KitKind
  discountCents: number
  isActive: boolean
  deletedAt?: Date | string | null
  items: ReadonlyArray<{ productId: string; quantity: number }>
}

/** Una línea del carrito/pedido con su precio unitario actual (centavos COP). */
export interface BundleLine {
  productId: string
  quantity: number
  price: number
}

/** Un kit/combo efectivamente descontado. */
export interface AppliedBundle {
  kitId: string
  name: string
  kind: KitKind
  /** Cuántos kits completos se descontaron. */
  quantity: number
  /** Descuento por unidad de kit, en centavos COP. */
  discountPerUnit: number
}

export interface BundleDiscountResult {
  applied: AppliedBundle[]
  /** Suma de quantity × discountPerUnit, en centavos COP. */
  discountTotal: number
  /**
   * Unidades de cada producto (productId → cantidad) que quedaron dentro de un kit/combo
   * descontado. Esas unidades ya llevan su descuento: los cupones no se aplican sobre ellas.
   */
  bundledUnits: Record<string, number>
}

/**
 * Calcula el descuento de los kits/combos que el cliente agregó (README §35.3).
 *
 * Solo descuenta kits COMPLETOS: para cada kit pedido (en el orden en que se agregaron)
 * cuenta cuántas unidades se pueden armar con las cantidades que quedan en el carrito,
 * hasta lo pedido, y las "consume" para que dos kits que comparten un producto no se
 * descuenten con las mismas unidades. Se ignoran los kits inexistentes, inactivos,
 * borrados o sin descuento.
 *
 * El descuento por unidad nunca supera la suma ACTUAL de sus productos (si los precios
 * bajaron después de guardar el kit, el kit queda en $0 como mínimo, nunca negativo).
 *
 * La usan el carrito (para mostrarlo) y CreateOrder (para cobrarlo, con datos de la BD).
 */
export function computeBundleDiscount(
  lines: readonly BundleLine[],
  requests: readonly BundleRequest[],
  definitions: readonly BundleDefinition[],
): BundleDiscountResult {
  const remaining = new Map<string, number>()
  const price = new Map<string, number>()
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity <= 0) continue
    remaining.set(l.productId, (remaining.get(l.productId) ?? 0) + l.quantity)
    price.set(l.productId, l.price)
  }

  // Un mismo kit pedido dos veces cuenta como una sola solicitud con la suma.
  const requested = new Map<string, number>()
  for (const r of requests) {
    if (!Number.isInteger(r.quantity) || r.quantity <= 0) continue
    requested.set(r.kitId, (requested.get(r.kitId) ?? 0) + r.quantity)
  }

  const byId = new Map(definitions.map((d) => [d.id, d]))
  const applied: AppliedBundle[] = []
  const bundledUnits: Record<string, number> = {}

  for (const [kitId, wanted] of requested) {
    const def = byId.get(kitId)
    if (!def || !def.isActive || def.deletedAt || def.discountCents <= 0 || def.items.length === 0) continue

    let possible = wanted
    for (const item of def.items) {
      if (item.quantity <= 0) { possible = 0; break }
      possible = Math.min(possible, Math.floor((remaining.get(item.productId) ?? 0) / item.quantity))
    }
    if (possible <= 0) continue

    const itemsTotal = def.items.reduce((sum, i) => sum + (price.get(i.productId) ?? 0) * i.quantity, 0)
    const discountPerUnit = Math.min(def.discountCents, itemsTotal)
    if (discountPerUnit <= 0) continue

    for (const item of def.items) {
      remaining.set(item.productId, (remaining.get(item.productId) ?? 0) - item.quantity * possible)
      bundledUnits[item.productId] = (bundledUnits[item.productId] ?? 0) + item.quantity * possible
    }
    applied.push({ kitId, name: def.name, kind: def.kind, quantity: possible, discountPerUnit })
  }

  const discountTotal = applied.reduce((sum, a) => sum + a.quantity * a.discountPerUnit, 0)
  return { applied, discountTotal, bundledUnits }
}
