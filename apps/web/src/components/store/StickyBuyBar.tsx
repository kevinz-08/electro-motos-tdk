'use client'

/**
 * Mini card fija de compra para móvil (Fase 4, ítem 1, fricción C1).
 *
 * Mantiene una acción de compra siempre a la vista: aparece desde que carga la
 * ficha, se oculta mientras el bloque de compra real (`targetId`) está completo
 * en pantalla —así nunca hay dos botones a la vez— y vuelve en cuanto sale de
 * ella, hacia arriba o hacia abajo.
 *
 * Mientras se ve, publica su alto en `--buy-bar-height` para que el botón
 * flotante de WhatsApp suba y no la tape. Además reserva ese alto al final del
 * `body`, de modo que el pie de página no quede oculto detrás.
 *
 * Solo móvil (`md:hidden`): en escritorio la ficha cabe en una pantalla. No se
 * pinta con el producto agotado. Como la ficha es estática, la barra se monta al
 * hidratar y no cambia el HTML prerenderizado.
 */
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Product } from '@h2r/domain'
import { toast } from 'sonner'
import { useCart } from '@/lib/cart'
import { PriceTag } from '@/components/store/PriceTag'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { toGaItem, toPesos, track } from '@/lib/analytics'

export function StickyBuyBar({ product, targetId }: { product: Product; targetId: string }) {
  const { addItem } = useCart()
  const [visible, setVisible] = useState(false)
  const [height, setHeight] = useState(0)
  const barRef = useRef<HTMLDivElement>(null)
  const image = product.images[0]

  useEffect(() => {
    const target = document.getElementById(targetId)
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      // Oculta solo con el bloque entero en pantalla: asomando a medias, el
      // botón real todavía no se puede usar bien.
      ([entry]) => setVisible(entry!.intersectionRatio < 0.99),
      // -64px: el navbar fijo (h-16) tapa esa franja superior.
      { threshold: [0, 0.99, 1], rootMargin: '-64px 0px 0px 0px' },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [targetId])

  // Alto real de la barra (0 en escritorio, donde está oculta con CSS).
  useEffect(() => {
    const bar = barRef.current
    if (!bar || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeight(bar.offsetHeight))
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    document.body.style.paddingBottom = `${height}px`
    return () => {
      document.body.style.paddingBottom = ''
    }
  }, [height])

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--buy-bar-height', `${visible ? height : 0}px`)
    return () => {
      root.style.removeProperty('--buy-bar-height')
    }
  }, [visible, height])

  if (product.stock === 0) return null

  return (
    <div
      ref={barRef}
      data-testid="sticky-buy-bar"
      aria-hidden={!visible}
      className={`md:hidden fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-t border-gray-200 bg-white px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.1)] transition-transform duration-200 ${
        visible ? 'translate-y-0' : 'translate-y-full pointer-events-none'
      }`}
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
