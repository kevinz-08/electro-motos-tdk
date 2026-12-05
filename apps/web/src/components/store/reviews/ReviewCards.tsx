'use client'

/**
 * Cards de reseñas de la ficha (README §35.4). Todas tienen un recuadro cuadrado arriba: la foto,
 * o el comentario centrado si no hay foto. Fila deslizable con snap centrado en móvil y cuadrícula
 * en escritorio; en móvil avanza sola cada 4,5 s (useAutoScroll). Tocar el recuadro abre un visor
 * con la foto y la reseña completa.
 */
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { X } from 'lucide-react'
import { StarRating } from '@/components/store/ProductTrustSignals'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { useAutoScroll } from '@/lib/use-auto-scroll'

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
  const rowRef = useRef<HTMLUListElement>(null)
  // En móvil la fila avanza sola para mostrar todas las reseñas; se detiene con el visor abierto.
  useAutoScroll(rowRef, { intervalMs: 4500, enabled: zoomed === null })

  useEffect(() => {
    if (!zoomed) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setZoomed(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomed])

  return (
    <>
      {/* Móvil: fila deslizable donde cada card se detiene CENTRADA (snap-center) y el relleno
          lateral deja centradas también la primera y la última. Escritorio: cuadrícula de 3. */}
      <ul ref={rowRef} className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-4 px-[max(1rem,calc((100vw_-_min(78vw,320px))/2))] pb-2 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible">
        {reviews.map((r) => (
          <li
            key={r.id}
            className="relative shrink-0 snap-center w-[78vw] max-w-[320px] md:w-auto md:max-w-none overflow-hidden rounded-xl border border-gray-200 bg-white flex flex-col"
          >
            {/* Recuadro cuadrado arriba, igual en todas las cards: la foto, o si no hay foto el
                comentario centrado y más grande. Así todas tienen la misma forma y se leen bien. */}
            <button
              type="button"
              onClick={() => setZoomed(r)}
              aria-label={r.imageUrl ? `Ampliar la foto de la reseña de ${r.authorName}` : `Leer la reseña completa de ${r.authorName}`}
              className="group relative block aspect-square w-full overflow-hidden bg-gray-50 text-left"
            >
              {r.imageUrl ? (
                <Image
                  src={cloudinaryUrl(r.imageUrl, 'card')}
                  alt={`Foto de ${r.authorName}`}
                  fill
                  sizes="(max-width: 768px) 78vw, 360px"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <span className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  <span aria-hidden="true" className="font-serif text-5xl leading-none text-sky-300">&ldquo;</span>
                  <span className="mt-1 text-base sm:text-lg font-medium leading-relaxed text-gray-800 line-clamp-6 break-words">
                    {r.comment}
                  </span>
                </span>
              )}
            </button>
            <div className="flex flex-1 flex-col p-3.5">
              <div className="flex items-center justify-between gap-2">
                <StarRating average={r.rating} />
                <time className="text-[11px] text-gray-400" dateTime={r.createdAt}>{dateFormat.format(new Date(r.createdAt))}</time>
              </div>
              {r.imageUrl && (
                <p className="mt-1.5 text-sm leading-relaxed text-gray-700 line-clamp-2 break-words">{r.comment}</p>
              )}
              <p className="mt-auto pt-2.5 text-xs font-semibold text-gray-900">{r.authorName}</p>
            </div>
          </li>
        ))}
      </ul>

      {zoomed && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setZoomed(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Reseña de ${zoomed.authorName}`}
        >
          <button
            type="button"
            onClick={() => setZoomed(null)}
            aria-label="Cerrar"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex w-full max-w-3xl flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            {zoomed.imageUrl && (
              <div className="relative h-[60vh] w-full">
                <Image src={cloudinaryUrl(zoomed.imageUrl, 'detail')} alt={`Foto de ${zoomed.authorName}`} fill sizes="(max-width: 768px) 100vw, 768px" className="object-contain" />
              </div>
            )}
            {/* Reseña completa: en la card el texto va recortado. */}
            <div className={`${zoomed.imageUrl ? 'max-h-[25vh]' : 'max-h-[70vh]'} overflow-y-auto rounded-xl bg-white p-4 sm:p-5`}>
              <div className="flex items-center justify-between gap-2">
                <StarRating average={zoomed.rating} />
                <span className="text-xs font-semibold text-gray-900">{zoomed.authorName}</span>
              </div>
              <p className="mt-2 text-sm sm:text-base leading-relaxed text-gray-700 whitespace-pre-line break-words">{zoomed.comment}</p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
