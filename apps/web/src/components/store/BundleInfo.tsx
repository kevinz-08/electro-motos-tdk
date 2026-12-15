/**
 * Información de compra de kits y combos, la misma que tiene la ficha de un
 * producto individual: estimación de entrega, costo de envío a la ciudad del
 * comprador, beneficios y políticas (envíos, cambios, medios de pago, garantía).
 *
 * Un kit/combo no tiene beneficios ni compatibilidad escritos a mano como un
 * producto, así que los beneficios se arman con sus propios datos (ahorro, piezas)
 * y el acordeón de compatibilidad no se muestra. Server Components salvo
 * `ProductShippingEstimate`, que es cliente por el cotizador.
 */
import { Check } from 'lucide-react'
import { DeliveryEstimate } from '@/components/store/DeliveryEstimate'
import { ProductShippingEstimate } from '@/components/store/ProductShippingEstimate'
import { ProductPolicyInfo } from '@/components/store/ProductPolicyInfo'
import { formatCOP } from '@/components/store/PriceTag'
import { bundlePieceCount, bundleSavingsPercent } from '@/lib/bundle-info'
import type { KitSummary } from '@/lib/kits'
import type { getCachedCroSettings } from '@/lib/cache'

type CroSettings = Awaited<ReturnType<typeof getCachedCroSettings>>

/** Entrega estimada + costo de envío. No se muestra si el kit no tiene unidades disponibles. */
export function BundleDeliveryInfo({
  kit,
  cro,
  className = '',
}: {
  kit: Pick<KitSummary, 'kind' | 'price' | 'availableUnits' | 'items'>
  cro: CroSettings
  className?: string
}) {
  if (kit.availableUnits <= 0) return null
  return (
    <div className={className}>
      <DeliveryEstimate
        minDays={cro.shippingEtaMinDays}
        maxDays={cro.shippingEtaMaxDays}
        cutoffHour={cro.shippingCutoffHour}
      />
      <ProductShippingEstimate
        items={kit.items.map((i) => ({ productId: i.productId, quantity: i.quantity }))}
        price={kit.price}
        freeShippingThreshold={cro.freeShippingThreshold}
        subject={kit.kind === 'COMBO' ? 'Este combo' : 'Este kit'}
        className="mt-4"
      />
    </div>
  )
}

/** "Beneficios" del kit/combo, calculados con sus propios datos. */
export function BundleBenefits({
  kit,
  className = '',
}: {
  kit: Pick<KitSummary, 'kind' | 'discountCents' | 'itemsTotal' | 'items'>
  className?: string
}) {
  const pieces = bundlePieceCount(kit.items)
  const percent = bundleSavingsPercent(kit)
  const noun = kit.kind === 'COMBO' ? 'combo' : 'kit'
  const benefits = [
    ...(kit.discountCents > 0
      ? [`Ahorras ${formatCOP(kit.discountCents)}${percent > 0 ? ` (${percent}%)` : ''} frente a comprar cada pieza por separado.`]
      : []),
    `${pieces} ${pieces === 1 ? 'pieza' : 'piezas'} para el mismo trabajo, en un solo pedido.`,
    `El descuento del ${noun} se aplica automáticamente en el carrito.`,
  ]
  return (
    <div className={className}>
      <h3 className="text-base font-semibold text-gray-900 mb-3">Beneficios</h3>
      <ul className="space-y-2">
        {benefits.map((text) => (
          <li key={text} className="flex items-start gap-2.5 text-sm text-gray-600">
            <span className="mt-0.5 w-4 h-4 rounded-full bg-sky-100 text-sky-500 flex items-center justify-center shrink-0">
              <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
            </span>
            {text}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Política de envíos, cambios y devoluciones, medios de pago y garantía (igual que en un producto). */
export function BundlePolicies({ cro, className = '' }: { cro: CroSettings; className?: string }) {
  return (
    <ProductPolicyInfo
      compatibility={[]}
      freeShippingThreshold={cro.freeShippingThreshold}
      warrantyMonths={null}
      className={className}
    />
  )
}
