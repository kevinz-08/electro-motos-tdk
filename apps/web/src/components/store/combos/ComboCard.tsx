/**
 * Tarjeta de combo para `/combos` y "otros combos" (README §35.3). Server Component; solo el
 * botón de agregar es de cliente.
 *
 * A diferencia de KitCard, destaca la moto, el ahorro y las PARTES que cubre el combo
 * (las categorías de sus productos), con las fotos de los productos apiladas.
 */
import Link from 'next/link'
import Image from 'next/image'
import { Bike } from 'lucide-react'
import { kitPath } from '@h2r/domain'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { formatCOP } from '@/components/store/PriceTag'
import type { KitSummary } from '@/lib/kits'
import { AddComboButton } from './AddComboButton'
import { comboPieceCount, comboSavingsPercent, groupComboParts } from './combo-parts'

export function ComboCard({ combo, className = '' }: { combo: KitSummary; className?: string }) {
  const href = kitPath('COMBO', combo.slug)
  const parts = groupComboParts(combo)
  const percent = comboSavingsPercent(combo)
  const hasOwnImage = !combo.imageIsFallback && combo.imageMobile

  return (
    <article className={`group relative flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm hover:shadow-lg transition-shadow ${className}`}>
      {/* Imagen: la del combo o un mosaico con las fotos de sus productos */}
      <Link href={href} tabIndex={-1} aria-hidden className="relative block aspect-[4/3] bg-gray-50 overflow-hidden">
        {hasOwnImage ? (
          <Image
            src={cloudinaryUrl(combo.imageMobile!, 'card')}
            alt=""
            fill
            sizes="(max-width: 640px) 80vw, 360px"
            className="object-cover group-hover:scale-[1.03] transition-transform duration-500"
          />
        ) : (
          <div className="absolute inset-0 grid grid-cols-2 gap-px bg-gray-100">
            {combo.items.slice(0, 4).map((item) => (
              <div key={item.productId} className="relative bg-white">
                {item.image && (
                  <Image src={cloudinaryUrl(item.image, 'card')} alt="" fill sizes="(max-width: 640px) 50vw, 200px" className="object-contain p-3" />
                )}
              </div>
            ))}
          </div>
        )}
        {percent > 0 && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-sky-500 px-3 py-1 text-xs font-black text-white shadow-sm">
            Ahorras {percent}%
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        {combo.modelLabel && (
          <p className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
            <Bike className="w-3.5 h-3.5" aria-hidden="true" />
            {combo.modelLabel}
          </p>
        )}
        <Link href={href} className="text-lg font-bold leading-snug text-gray-900 hover:text-sky-600">
          {combo.name}
        </Link>

        <p className="mt-1 text-xs text-gray-500">
          {comboPieceCount(combo)} piezas · {parts.length} {parts.length === 1 ? 'parte' : 'partes'} de la moto
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Partes que cubre el combo">
          {parts.map((p) => (
            <li key={p.name} className="rounded-md border border-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-600">
              {p.name}
            </li>
          ))}
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            {combo.discountCents > 0 && (
              <p className="text-xs text-gray-400 line-through">{formatCOP(combo.itemsTotal)}</p>
            )}
            <p className="text-2xl font-black tracking-tight text-gray-900">{formatCOP(combo.price)}</p>
            {combo.discountCents > 0 && (
              <p className="text-xs font-semibold text-emerald-600">Ahorras {formatCOP(combo.discountCents)}</p>
            )}
          </div>
          <AddComboButton combo={combo} />
        </div>
      </div>
    </article>
  )
}
