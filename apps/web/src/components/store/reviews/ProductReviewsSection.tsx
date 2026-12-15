/**
 * Reseñas de la ficha (README §35.4), justo antes de "Productos relacionados".
 *
 * Server Component: resumen con barras por estrella, cards de las reseñas más recientes y el
 * formulario abierto "Deja una reseña de este producto". Las cards se muestran desde la
 * primera reseña; las estrellas junto al precio y el JSON-LD siguen usando `reviewsMinCount`.
 */
import type { RatingSummary } from '@h2r/domain'
import { StarRating } from '@/components/store/ProductTrustSignals'
import { ReviewCards, type ReviewCardData } from './ReviewCards'
import { PublicReviewForm } from './PublicReviewForm'

interface Props {
  /** Reseñas de un producto. Ignorado si hay `kitId`. */
  productId?: string
  /** Reseñas de un kit o combo (se publican con `POST /kit-reviews`). */
  kitId?: string
  /** Cómo llamar a lo reseñado en los textos. */
  noun?: 'producto' | 'kit' | 'combo'
  productName: string
  summary: RatingSummary | null
  latest: ReviewCardData[]
  /** Cuántas cards como máximo trae `latest` (para avisar que hay más). */
  shownLimit: number
  /**
   * Respaldo para kits/combos sin reseñas propias: las reseñas de los productos que incluye.
   * Solo se muestran mientras no haya ninguna propia.
   */
  fallback?: { summary: RatingSummary | null; latest: ReviewCardData[] }
}

export function ProductReviewsSection({
  productId, kitId, noun = 'producto', productName, summary: ownSummary, latest: ownLatest, shownLimit, fallback,
}: Props) {
  const count = ownSummary?.count ?? 0
  const usingFallback = count === 0 && !!fallback && fallback.latest.length > 0
  const summary = usingFallback ? fallback.summary : ownSummary
  const latest = usingFallback ? fallback.latest : ownLatest

  return (
    <section id="resenas" className="mt-16 border-t border-gray-100 pt-10 scroll-mt-24" aria-labelledby="resenas-titulo">
      <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 id="resenas-titulo" className="text-2xl font-bold text-gray-900">Reseñas de clientes</h2>
          <p className="mt-1 text-sm text-gray-500">
            {count === 0
              ? `Todavía no hay reseñas de este ${noun}.${usingFallback ? ' Mientras tanto, esto opinan los clientes de los productos que incluye.' : ''}`
              : `${count} ${count === 1 ? 'reseña' : 'reseñas'} de clientes.`}
          </p>
        </div>

        {summary && (
          <div className="flex items-center gap-5 rounded-2xl border border-gray-200 px-5 py-4">
            <div className="text-center">
              <p className="text-4xl font-black tracking-tight text-gray-900">{summary.average.toFixed(1)}</p>
              <StarRating average={summary.average} />
              <p className="mt-1 text-xs text-gray-400">de 5</p>
            </div>
            <ul className="w-44 space-y-1" aria-label="Distribución por estrellas">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const n = summary.distribution[star]
                const pct = summary.count > 0 ? Math.round((n / summary.count) * 100) : 0
                return (
                  <li key={star} className="flex items-center gap-2 text-xs text-gray-500">
                    <span className="w-3 text-right">{star}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <span className="block h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="w-6 text-right tabular-nums">{n}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      {latest.length > 0 && (
        <div className="mt-6">
          <ReviewCards reviews={latest} />
          {!usingFallback && count > shownLimit && (
            <p className="mt-3 text-xs text-gray-400">Mostrando las {shownLimit} reseñas más recientes.</p>
          )}
        </div>
      )}

      <div className="mt-6">
        <PublicReviewForm productId={productId} kitId={kitId} noun={noun} productName={productName} isFirst={count === 0} />
      </div>
    </section>
  )
}
