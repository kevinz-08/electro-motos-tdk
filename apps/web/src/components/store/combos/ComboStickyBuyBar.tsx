'use client'

/**
 * Mini card fija de compra del combo en móvil (README §35.3). Mismo comportamiento que la
 * de la ficha de producto (`useStickyBuyBar`): se oculta mientras el bloque de compra del
 * combo está completo en pantalla y aparece en cuanto sale. Muestra foto, nombre, precio
 * del combo (con la suma tachada), lo que se ahorra y "Agregar combo".
 */
import Image from 'next/image'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { formatCOP, PriceTag } from '@/components/store/PriceTag'
import { useAddKitToCart } from '@/lib/use-add-kit-to-cart'
import { stickyBarClassName, useStickyBuyBar } from '@/lib/use-sticky-buy-bar'
import type { KitSummary } from '@/lib/kits'

export function ComboStickyBuyBar({ combo, targetId }: { combo: KitSummary; targetId: string }) {
  const addKit = useAddKitToCart()
  const { visible, barRef } = useStickyBuyBar(targetId)
  const image = combo.imageIsFallback ? combo.items[0]?.image ?? null : combo.imageMobile

  if (combo.availableUnits <= 0) return null

  return (
    <div ref={barRef} data-testid="combo-sticky-buy-bar" aria-hidden={!visible} className={stickyBarClassName(visible)}>
      <div className="flex items-center gap-3">
        {image && (
          <div className="relative w-11 h-11 shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
            <Image src={cloudinaryUrl(image, 'thumbnail')} alt="" fill sizes="44px" className="object-contain p-0.5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-gray-600">{combo.name}</p>
          <PriceTag price={combo.price} compareAtPrice={combo.discountCents > 0 ? combo.itemsTotal : null} size="sm" hideBadge />
        </div>
        {combo.discountCents > 0 && (
          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">
            Ahorras {formatCOP(combo.discountCents)}
          </span>
        )}
      </div>
      <button
        type="button"
        tabIndex={visible ? 0 : -1}
        onClick={() => addKit(combo)}
        className="mt-2 w-full rounded-xl bg-sky-400 py-2.5 text-sm font-bold text-black hover:bg-sky-500 hover:text-white active:scale-95 transition-all"
      >
        Agregar combo
      </button>
    </div>
  )
}
