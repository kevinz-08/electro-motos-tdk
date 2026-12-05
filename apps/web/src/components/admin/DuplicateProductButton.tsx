'use client'

/**
 * Botón "Duplicar" de un producto (admin). Abre un modal que explica qué se copia y,
 * al confirmar, llama a POST /admin/products/:id/duplicate y lleva a la edición de la
 * copia con ?duplicado=1 (la página muestra el aviso de lo que falta revisar).
 *
 * variant="row"    → enlace pequeño para la tabla de /admin/productos.
 * variant="button" → botón para el encabezado de la edición del producto.
 */
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Copy, Loader2, X } from 'lucide-react'
import { apiClient } from '@/lib/api-client'
import { revalidateAdminCache } from '@/lib/revalidate'
import { CACHE_TAGS } from '@/lib/cache-tags'

interface Props {
  id: string
  name: string
  variant?: 'row' | 'button'
}

export function DuplicateProductButton({ id, name, variant = 'row' }: Props) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { data: session } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, loading])

  const handleDuplicate = async () => {
    setLoading(true)
    setError(null)
    const res = await apiClient(session?.user?.accessToken).post<{ id: string; name: string }>(
      `/admin/products/${id}/duplicate`,
    )
    if (!res.ok) {
      setError(res.error ?? 'Error al duplicar el producto')
      setLoading(false)
      return
    }
    await revalidateAdminCache([CACHE_TAGS.products])
    // El modal queda en "loading" hasta que la navegación termine: evita un segundo clic.
    router.push(`/admin/productos/${res.data.id}?duplicado=1`)
  }

  return (
    <>
      {variant === 'row' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Duplicar ${name}`}
          title="Duplicar"
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-white/20 hover:text-sky-400 transition-all"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors"
        >
          <Copy className="w-4 h-4" />
          Duplicar
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => !loading && setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="duplicate-title"
            className="w-full max-w-lg rounded-xl border border-white/10 bg-[#111] p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="duplicate-title" className="text-lg font-bold text-white">Duplicar producto</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={loading}
                aria-label="Cerrar"
                className="text-white/30 hover:text-white disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="mt-3 text-sm text-white/60">
              Se creará una copia de <span className="font-semibold text-white">{name}</span> llamada{' '}
              <span className="font-semibold text-white">&lsquo;{name} (Copia)&rsquo;</span>.
            </p>

            <div className="mt-4 rounded-lg border border-white/10 bg-white/5 p-4">
              <p className="text-sm font-semibold text-white">Ten en cuenta:</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-white/60">
                <li>La copia se crea <strong className="text-white/80">inactiva</strong>. Cuando esté lista, marca &ldquo;Producto activo&rdquo; y guarda.</li>
                <li>El <strong className="text-white/80">stock inicial es 0</strong> y las ventas y recomendaciones empiezan en 0.</li>
                <li>El <strong className="text-white/80">SKU y el slug son provisionales</strong> (terminan en &ldquo;COPIA&rdquo;). Cámbialos por los definitivos.</li>
                <li>Las <strong className="text-white/80">compatibilidades por moto</strong> se copian <strong className="text-white/80">sin verificar</strong>: revísalas y verifica las que apliquen.</li>
                <li>Las imágenes se comparten con el original (no se vuelven a subir).</li>
                <li>Se copian precio, descripción, beneficios, referencias OEM, productos sugeridos, datos del repuesto y medidas.</li>
              </ol>
            </div>

            {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={loading}
                className="rounded-lg px-4 py-2 text-sm font-medium text-white/50 hover:text-white disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDuplicate}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-400 disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? 'Duplicando…' : 'Duplicar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
