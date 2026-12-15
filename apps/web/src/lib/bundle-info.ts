/**
 * Cálculos puros de la información de kits y combos (sin React), para poder probarlos aparte.
 */

/** Porcentaje de ahorro redondeado hacia abajo (nunca exagera el descuento, igual que PriceTag). */
export function bundleSavingsPercent(kit: { discountCents: number; itemsTotal: number }): number {
  if (kit.discountCents <= 0 || kit.itemsTotal <= 0) return 0
  return Math.floor((kit.discountCents / kit.itemsTotal) * 100)
}

/** Total de piezas (suma de cantidades) de un kit o combo. */
export function bundlePieceCount(items: ReadonlyArray<{ quantity: number }>): number {
  return items.reduce((sum, i) => sum + i.quantity, 0)
}
