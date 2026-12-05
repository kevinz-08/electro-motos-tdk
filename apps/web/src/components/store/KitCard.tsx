'use client'

/**
 * Tarjeta de un kit (docs/seo/plan-kits.md). La usan el hub de modelo, `/kits`
 * y `/kits/[slug]`.
 *
 * "Agregar kit al carrito" (useAddKitToCart) agrega sus productos como líneas normales
 * y recuerda el kit en el carrito para cobrar su descuento (README §35.3). Sirve
 * también para combos (enlaces y textos según `kit.kind`).
 */
import Link from 'next/link'
import Image from 'next/image'
import { kitPath } from '@h2r/domain'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { useAddKitToCart } from '@/lib/use-add-kit-to-cart'
import { PriceTag } from '@/components/store/PriceTag'
import type { KitSummary } from '@/lib/kits'

export function KitCard({ kit, className = '' }: { kit: KitSummary; className?: string }) {
  const addKit = useAddKitToCart()
  const hasDiscount = kit.discountCents > 0
  const href = kitPath(kit.kind, kit.slug)

  return (
    <div className={`rounded-2xl border border-gray-200 p-5 flex flex-col ${className}`}>
      {kit.imageDesktop && (
        <Link href={href} tabIndex={-1} aria-hidden className="relative mb-4 block aspect-[16/9] overflow-hidden rounded-xl bg-gray-50">
          <picture>
            <source media="(min-width: 768px)" srcSet={cloudinaryUrl(kit.imageDesktop, 'card')} />
            <img
              src={cloudinaryUrl(kit.imageMobile ?? kit.imageDesktop, 'card')}
              alt=""
              loading="lazy"
              className={`absolute inset-0 h-full w-full ${kit.imageIsFallback ? 'object-contain p-3' : 'object-cover'}`}
            />
          </picture>
        </Link>
      )}
      <Link href={href} className="font-bold text-gray-900 hover:text-sky-600 leading-snug">
        {kit.name}
      </Link>
      {kit.description && <p className="mt-1 text-sm text-gray-500 line-clamp-2">{kit.description}</p>}

      <ul className="mt-3 flex flex-wrap gap-2">
        {kit.items.map((item) => (
          <li key={item.productId} className="flex items-center gap-1.5 rounded-full border border-gray-100 bg-gray-50 pl-1 pr-2.5 py-1 text-xs text-gray-600">
            <span className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full bg-white">
              {item.image ? (
                <Image src={cloudinaryUrl(item.image, 'thumbnail')} alt="" fill sizes="24px" className="object-contain" />
              ) : null}
            </span>
            {item.name}{item.quantity > 1 && ` ×${item.quantity}`}
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-4 flex items-center justify-between gap-3">
        <div>
          <PriceTag price={kit.price} compareAtPrice={hasDiscount ? kit.itemsTotal : null} size="md" />
          {kit.availableUnits <= 3 && (
            <p className="mt-0.5 text-xs text-amber-600 font-medium">Solo {kit.availableUnits} disponible{kit.availableUnits === 1 ? '' : 's'}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => addKit(kit)}
          className="shrink-0 rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-sky-500 hover:text-white active:scale-95 transition-all"
        >
          {kit.kind === 'COMBO' ? 'Agregar combo' : 'Agregar kit'}
        </button>
      </div>
    </div>
  )
}
