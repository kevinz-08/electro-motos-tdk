'use client'

/**
 * Botón "Compartir" de la ficha de producto.
 *
 * Abre un menú con WhatsApp, Facebook, X, Telegram y "Copiar vínculo". Si el
 * navegador tiene hoja nativa de compartir (móviles), añade "Más opciones" para
 * llegar a las apps que no tienen enlace web, como Instagram.
 *
 * El vínculo se arma al abrir el menú, sin los parámetros de la URL, para no
 * reenviar etiquetas de campaña de quien comparte.
 */
import { useEffect, useRef, useState } from 'react'
import { Check, Ellipsis, Link2, Share2 } from 'lucide-react'

interface Props {
  productName: string
  className?: string
}

/** Logos de marca (lucide no los incluye). */
const NETWORKS = [
  {
    label: 'WhatsApp',
    color: 'text-[#25D366]',
    href: (url: string, text: string) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
    path: 'M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.23-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.91-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.42-.08-.12-.27-.2-.57-.35zM12 0C5.37 0 0 5.37 0 12c0 2.11.55 4.1 1.52 5.83L.06 23.85l6.16-1.61A11.94 11.94 0 0012 24c6.63 0 12-5.37 12-12S18.63 0 12 0zm0 21.82a9.8 9.8 0 01-5-1.37l-.36-.21-3.66.96.98-3.57-.24-.37A9.79 9.79 0 012.18 12C2.18 6.58 6.58 2.18 12 2.18S21.82 6.58 21.82 12 17.42 21.82 12 21.82z',
  },
  {
    label: 'Facebook',
    color: 'text-[#1877F2]',
    href: (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    path: 'M24 12.07C24 5.45 18.63.07 12 .07S0 5.45 0 12.07c0 5.99 4.39 10.95 10.13 11.86v-8.39H7.08v-3.47h3.05V9.43c0-3 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.52c-1.49 0-1.96.93-1.96 1.87v2.25h3.33l-.53 3.47h-2.8v8.39C19.61 23.03 24 18.06 24 12.07z',
  },
  {
    label: 'X (Twitter)',
    color: 'text-black',
    href: (url: string, text: string) =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
    path: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  },
  {
    label: 'Telegram',
    color: 'text-[#229ED9]',
    href: (url: string, text: string) =>
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
    path: 'M12 0C5.37 0 0 5.37 0 12s5.37 12 12 12 12-5.37 12-12S18.63 0 12 0zm5.56 8.24l-1.97 9.28c-.15.66-.54.82-1.09.51l-3-2.21-1.45 1.39c-.16.16-.3.3-.61.3l.22-3.06 5.57-5.03c.24-.21-.05-.33-.37-.12l-6.88 4.33-2.96-.92c-.64-.2-.66-.64.14-.95l11.57-4.46c.54-.2 1.01.13.83.94z',
  },
]

const ITEM_CLASS =
  'flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors'

export function ShareProductButton({ productName, className = '' }: Props) {
  // El vínculo solo existe con el menú abierto: en el servidor no hay `window`.
  const [url, setUrl] = useState<string | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'error'>('idle')
  const rootRef = useRef<HTMLDivElement>(null)
  const open = url !== null

  const close = () => setUrl(null)

  // Cerrar al tocar fuera o con Escape.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setUrl(null)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUrl(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const toggle = () => {
    setCopyState('idle')
    setUrl(open ? null : `${window.location.origin}${window.location.pathname}`)
  }

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      setCopyState('ok')
    } catch {
      setCopyState('error')
    }
  }

  const nativeShare = async (link: string) => {
    close()
    try {
      await navigator.share({ title: productName, url: link })
    } catch {
      // El usuario cerró la hoja de compartir: no es un error.
    }
  }

  return (
    <div ref={rootRef} className={className}>
      <button
        type="button"
        onClick={toggle}
        aria-label="Compartir producto"
        aria-expanded={open}
        className="flex w-9 h-9 items-center justify-center rounded-full bg-white shadow-md border border-gray-100 text-gray-500 hover:text-gray-900 hover:shadow-lg active:scale-90 transition-all"
      >
        <Share2 className="w-4 h-4" aria-hidden="true" />
      </button>

      {url !== null && (
        <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl border border-gray-200 bg-white py-1 shadow-xl">
          {NETWORKS.map((network) => (
            <a
              key={network.label}
              href={network.href(url, productName)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
              className={ITEM_CLASS}
            >
              <svg className={`w-4 h-4 shrink-0 ${network.color}`} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d={network.path} />
              </svg>
              {network.label}
            </a>
          ))}

          <button type="button" onClick={() => copy(url)} className={`${ITEM_CLASS} border-t border-gray-100`}>
            {copyState === 'ok' ? (
              <Check className="w-4 h-4 shrink-0 text-green-600" aria-hidden="true" />
            ) : (
              <Link2 className="w-4 h-4 shrink-0 text-sky-500" aria-hidden="true" />
            )}
            <span aria-live="polite">
              {copyState === 'ok' ? 'Vínculo copiado' : copyState === 'error' ? 'No se pudo copiar' : 'Copiar vínculo'}
            </span>
          </button>

          {typeof navigator.share === 'function' && (
            <button type="button" onClick={() => nativeShare(url)} className={ITEM_CLASS}>
              <Ellipsis className="w-4 h-4 shrink-0 text-sky-500" aria-hidden="true" />
              Más opciones
            </button>
          )}
        </div>
      )}
    </div>
  )
}
