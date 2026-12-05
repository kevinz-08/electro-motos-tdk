/**
 * Utilidades de presentación de los combos (README §35.3). Un combo junta productos
 * para distintas partes de una misma moto: se agrupan por la categoría de cada producto.
 */
import type { KitSummary } from '@/lib/kits'

export interface ComboPart {
  /** Nombre de la parte (categoría del producto). "Otros" si el producto no tiene categoría. */
  name: string
  items: KitSummary['items']
}

/** Productos del combo agrupados por parte, en el orden en que aparecen en el combo. */
export function groupComboParts(kit: KitSummary): ComboPart[] {
  const parts: ComboPart[] = []
  for (const item of kit.items) {
    const name = item.categoryName ?? 'Otros'
    const part = parts.find((p) => p.name === name)
    if (part) part.items.push(item)
    else parts.push({ name, items: [item] })
  }
  return parts
}

/** Porcentaje de ahorro redondeado hacia abajo (nunca exagera el descuento). */
export function comboSavingsPercent(kit: Pick<KitSummary, 'itemsTotal' | 'discountCents'>): number {
  if (kit.itemsTotal <= 0 || kit.discountCents <= 0) return 0
  return Math.floor((kit.discountCents / kit.itemsTotal) * 100)
}

/** Total de piezas del combo (suma de cantidades). */
export function comboPieceCount(kit: KitSummary): number {
  return kit.items.reduce((sum, i) => sum + i.quantity, 0)
}
