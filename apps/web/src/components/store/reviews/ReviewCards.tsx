'use client'

/**
 * Cards pequeñas de reseñas de la ficha (README §35.4). Fila deslizable en móvil y cuadrícula
 * en escritorio. La foto se amplía en un visor al tocarla.
 */
import { useEffect, useState } from 'react'
import Image from 'next/image'
import { X } from 'lucide-react'
import { StarRating } from '@/components/store/ProductTrustSignals'
import { cloudinaryUrl } from '@/lib/cloudinary'

export interface ReviewCardData {
  id: string
  rating: number
  comment: string
  authorName: string
  imageUrl: string | null
  createdAt: string
}

const dateFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })

export function ReviewCards({ reviews }: { reviews: ReviewCardData[] }) {
  const [zoomed, setZoomed] = useState<ReviewCardData | null>(null)

  useEffect(() => {
    if (!zoomed) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setZoomed(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomed])

  return (
    <>
      <ul className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-4 px-4 pb-2 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible">
        {reviews.map((r) => (
          <li
            key={r.id}
            className="relative shrink-0 snap-start w-[78vw] max-w-[300px] md:w-auto md:max-w-none rounded-xl border border-gray-200 bg-white p-4 flex flex-col"
          >
            <div className="flex items-center justify-between gap-2">
              <StarRating average={r.rating} />
              <time className="text-[11px] text-gray-400" dateTime={r.createdAt}>{dateFormat.format(new Date(r.createdAt))}</time>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-gray-700 line-clamp-5">{r.comment}</p>
            <div className="mt-auto flex items-end justify-between gap-3 pt-3">
              <p className="text-xs font-semibold text-gray-900">{r.authorName}</p>
              {r.imageUrl && (
                <button
                  type="button"
                  onClick={() => setZoomed(r)}
                  aria-label={`Ver la foto de la reseña de ${r.authorName}`}
                  className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 hover:opacity-90"
                >
                  <Image src={cloudinaryUrl(r.imageUrl, 'thumbnail')} alt="" fill sizes="56px" className="object-cover" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {zoomed?.imageUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setZoomed(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Foto de la reseña de ${zoomed.authorName}`}
        >
          <button
            type="button"
            onClick={() => setZoomed(null)}
            aria-label="Cerrar"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="relative h-[80vh] w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <Image src={cloudinaryUrl(zoomed.imageUrl, 'detail')} alt={`Foto de ${zoomed.authorName}`} fill sizes="(max-width: 768px) 100vw, 768px" className="object-contain" />
          </div>
        </div>
      )}
    </>
  )
}
