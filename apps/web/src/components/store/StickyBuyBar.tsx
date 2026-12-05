'use client'

/**
 * Mini card fija de compra para móvil (Fase 4, ítem 1, fricción C1).
 *
 * Mantiene una acción de compra siempre a la vista: aparece desde que carga la
 * ficha, se oculta mientras el bloque de compra real (`targetId`) está completo
 * en pantalla —así nunca hay dos botones a la vez— y vuelve en cuanto sale de
 * ella, hacia arriba o hacia abajo.
 *
 * El comportamiento vive en `useStickyBuyBar` (compartido con la barra de combos).
 * Mientras se ve, publica su alto en `--buy-bar-height` para que el botón
 * flotante de WhatsApp suba y no la tape. Además reserva ese alto al final del
 * `body`, de modo que el pie de página no quede oculto detrás.
 *
 * Solo móvil (`md:hidden`): en escritorio la ficha cabe en una pantalla. No se
 * pinta con el producto agotado. Como la ficha es estática, la barra se monta al
 * hidratar y no cambia el HTML prerenderizado.
 */
import Image from 'next/image'
import { Product } from '@h2r/domain'
import { toast } from 'sonner'
import { useCart } from '@/lib/cart'
import { PriceTag } from '@/components/store/PriceTag'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { toGaItem, toPesos, track } from '@/lib/analytics'
import { stickyBarClassName, useStickyBuyBar } from '@/lib/use-sticky-buy-bar'

export function StickyBuyBar({ product, targetId }: { product: Product; targetId: string }) {
  const { addItem } = useCart()
  const { visible, barRef } = useStickyBuyBar(targetId)
  const image = product.images[0]

  if (product.stock === 0) return null

  return (
    <div
      ref={barRef}
      data-testid="sticky-buy-bar"
      aria-hidden={!visible}
      className={stickyBarClassName(visible)}
    >
      <div className="flex items-center gap-3">
        {image && (
          <div className="relative w-11 h-11 shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
            <Image src={cloudinaryUrl(image, 'thumbnail')} alt="" fill sizes="44px" className="object-contain p-0.5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-gray-600">{product.name}</p>
          <PriceTag price={product.price} compareAtPrice={product.compareAtPrice} size="sm" />
        </div>
      </div>
      <button
        type="button"
        tabIndex={visible ? 0 : -1}
        onClick={() => {
          addItem(product, 1)
          track('add_to_cart', {
            currency: 'COP',
            value: toPesos(product.price * 1),
            items: [toGaItem(product, 1)],
          })
          toast.success('Agregado al carrito', { description: product.name })
        }}
        className="mt-2 w-full rounded-xl bg-sky-400 py-2.5 text-sm font-bold text-black hover:bg-sky-500 hover:text-white active:scale-95 transition-all"
      >
        Agregar al carrito
      </button>
    </div>
  )
}
