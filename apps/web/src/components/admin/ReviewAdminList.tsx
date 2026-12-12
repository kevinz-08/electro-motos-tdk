'use client'

/**
 * Lista de reseñas publicadas del admin (README §35.4). Borrar llama a
 * `DELETE /admin/reviews/:id` (NestJS), que borra también la foto y revalida la tienda.
 */
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { AlertTriangle, ExternalLink, Loader2, Search, Star, Trash2 } from 'lucide-react'
import { apiClient } from '@/lib/api-client'

export interface AdminReviewRow {
  id: string
  rating: number
  comment: string
  authorName: string
  email: string
  imageUrl: string | null
  createdAt: string
  /** Nombre del producto, kit o combo reseñado. */
  productName: string
  /** Ruta pública con ancla (ej. /producto/x#resenas, /combos/y#resenas). */
  productHref: string
}

/** Qué reseñas se listan: las de productos o las de kits y combos. */
export type ReviewScope = 'productos' | 'kits'

const dateFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-label={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`w-3.5 h-3.5 ${n <= value ? 'fill-amber-400 text-amber-400' : 'fill-white/10 text-white/10'}`} aria-hidden="true" />
      ))}
    </span>
  )
}

function buildHref(filters: { q: string; rating: number | null }, page: number, scope: ReviewScope = 'productos') {
  const sp = new URLSearchParams()
  if (scope === 'kits') sp.set('tipo', 'kits')
  if (filters.q) sp.set('q', filters.q)
  if (filters.rating) sp.set('rating', String(filters.rating))
  if (page > 1) sp.set('page', String(page))
  const qs = sp.toString()
  return `/admin/resenas${qs ? `?${qs}` : ''}`
}

export function ReviewAdminList({
  reviews, total, allCount, page, pageSize, filters, scope = 'productos',
}: {
  reviews: AdminReviewRow[]
  total: number
  allCount: number
  page: number
  pageSize: number
  filters: { q: string; rating: number | null }
  scope?: ReviewScope
}) {
  const router = useRouter()
  const { data: session } = useSession()
  /** Reseña que se va a borrar (abre el modal de confirmación). */
  const [toDelete, setToDelete] = useState<AdminReviewRow | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [q, setQ] = useState(filters.q)
  const [zoom, setZoom] = useState<string | null>(null)
  const pages = Math.max(1, Math.ceil(total / pageSize))

  const closeDelete = () => {
    if (deleting) return
    setToDelete(null)
    setDeleteError(null)
  }

  useEffect(() => {
    if (!toDelete) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !deleting) { setToDelete(null); setDeleteError(null) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toDelete, deleting])

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    setDeleteError(null)
    const res = await apiClient(session?.user?.accessToken).delete(`${scope === 'kits' ? '/admin/kit-reviews' : '/admin/reviews'}/${toDelete.id}`)
    setDeleting(false)
    if (!res.ok) {
      setDeleteError(res.error || 'No se pudo borrar la reseña. Intenta nuevamente.')
      return
    }
    setToDelete(null)
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.18em] text-white/25 uppercase mb-1">Clientes</p>
        <h1 className="text-2xl font-bold text-white tracking-tight">Reseñas</h1>
        <p className="text-white/40 text-sm mt-1">
          Cualquier persona puede dejar una reseña desde la ficha del {scope === 'kits' ? 'kit o combo' : 'producto'} y se publica al instante.
          Revísalas con frecuencia y borra las que no correspondan. {allCount} publicada{allCount === 1 ? '' : 's'} en total.
        </p>
      </div>

      {/* Productos / Kits y combos */}
      <div className="flex gap-1.5" role="group" aria-label="Tipo de reseña">
        {([['productos', 'Productos'], ['kits', 'Kits y combos']] as const).map(([value, label]) => (
          <Link
            key={value}
            href={buildHref({ q: '', rating: null }, 1, value)}
            aria-current={scope === value ? 'page' : undefined}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              scope === value ? 'bg-white text-black' : 'bg-white/5 text-white/50 hover:text-white'
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {/* Filtros */}
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault()
          router.push(buildHref({ q: q.trim(), rating: filters.rating }, 1, scope))
        }}
      >
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={scope === 'kits' ? 'Buscar por kit o combo…' : 'Buscar por producto…'}
            aria-label={scope === 'kits' ? 'Buscar por kit o combo' : 'Buscar por producto'}
            className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-white/25 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estrellas">
          {[null, 5, 4, 3, 2, 1].map((r) => (
            <Link
              key={r ?? 'all'}
              href={buildHref({ q: filters.q, rating: r }, 1, scope)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filters.rating === r ? 'bg-white text-black' : 'bg-white/5 text-white/50 hover:text-white'
              }`}
            >
              {r ? `${r} ★` : 'Todas'}
            </Link>
          ))}
        </div>
      </form>

      {reviews.length === 0 ? (
        <div className="bg-white/[0.03] border border-white/[0.06] rounded-2xl px-6 py-16 text-center">
          <p className="text-white/40 text-sm">
            {allCount === 0 ? 'Todavía no hay reseñas publicadas.' : 'Ninguna reseña coincide con los filtros.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-4 flex gap-4">
              {r.imageUrl ? (
                <button
                  type="button"
                  onClick={() => setZoom(r.imageUrl)}
                  className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-white/10"
                  aria-label="Ver foto"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del admin */}
                  <img src={r.imageUrl} alt="" className="h-full w-full object-cover" />
                </button>
              ) : (
                <div className="h-20 w-20 shrink-0 rounded-lg border border-dashed border-white/10 flex items-center justify-center text-[10px] text-white/20">
                  Sin foto
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars value={r.rating} />
                  <span className="text-sm font-semibold text-white">{r.authorName}</span>
                  <span className="text-xs text-white/40">{r.email}</span>
                  <span className="text-xs text-white/25">{dateFormat.format(new Date(r.createdAt))}</span>
                </div>
                <p className="mt-1.5 text-sm text-white/70 whitespace-pre-line break-words">{r.comment}</p>
                <Link
                  href={r.productHref}
                  target="_blank"
                  className="mt-2 inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
                >
                  {r.productName} <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </Link>
              </div>

              <div className="shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => { setDeleteError(null); setToDelete(r) }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-white/50 hover:border-red-400/50 hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Borrar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm text-white/50" aria-label="Paginación">
          <span>Página {page} de {pages} · {total} reseñas</span>
          <span className="flex gap-2">
            {page > 1 && <Link href={buildHref(filters, page - 1, scope)} className="rounded-lg bg-white/5 px-3 py-1.5 hover:text-white">← Anterior</Link>}
            {page < pages && <Link href={buildHref(filters, page + 1, scope)} className="rounded-lg bg-white/5 px-3 py-1.5 hover:text-white">Siguiente →</Link>}
          </span>
        </nav>
      )}

      {toDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={closeDelete}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-review-title"
            aria-describedby="delete-review-desc"
            className="w-full max-w-md rounded-xl border border-white/10 bg-[#111] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-400">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 id="delete-review-title" className="text-lg font-bold text-white">¿Seguro que quieres borrar esta reseña?</h2>
                <p id="delete-review-desc" className="mt-1 text-sm text-white/50">
                  Se quitará de la tienda de inmediato{toDelete.imageUrl ? ' y también se borrará su foto' : ''}. Esta acción no se puede deshacer.
                </p>
              </div>
            </div>

            <div className="mt-5 flex gap-3 rounded-lg border border-white/10 bg-white/5 p-3">
              {toDelete.imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element -- miniatura del admin */
                <img src={toDelete.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-md object-cover" />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2">
                  <Stars value={toDelete.rating} />
                  <span className="text-sm font-semibold text-white">{toDelete.authorName}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-white/40">{toDelete.productName}</p>
                <p className="mt-1 text-sm text-white/70 line-clamp-2 break-words">{toDelete.comment}</p>
              </div>
            </div>

            {deleteError && <p className="mt-3 text-sm text-red-400" role="alert">{deleteError}</p>}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeDelete}
                disabled={deleting}
                className="rounded-lg px-4 py-2 text-sm font-medium text-white/60 hover:text-white disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Trash2 className="w-4 h-4" aria-hidden="true" />}
                {deleting ? 'Borrando…' : 'Sí, borrar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {zoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setZoom(null)} role="dialog" aria-modal="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- visor del admin */}
          <img src={zoom} alt="Foto de la reseña" className="max-h-[85vh] max-w-full rounded-lg object-contain" />
        </div>
      )}
    </div>
  )
}
