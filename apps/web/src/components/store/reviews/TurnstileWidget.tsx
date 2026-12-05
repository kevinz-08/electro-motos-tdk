'use client'

/**
 * Widget de Cloudflare Turnstile (antispam de reseñas, README §35.4). Solo se pinta si existe
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY; sin ella el formulario funciona sin Turnstile (el API tampoco
 * lo exige si no tiene la clave secreta).
 *
 * `onToken` debe ser estable (p. ej. el setter de un useState).
 */
import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  remove: (id: string) => void
  reset: (id: string) => void
}

declare global {
  interface Window { turnstile?: TurnstileApi }
}

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''

export function TurnstileWidget({ onToken, resetKey }: { onToken: (token: string | null) => void; resetKey: number }) {
  const container = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  // true cuando el script ya está disponible (cargado ahora o en una visita anterior a la página).
  const [ready, setReady] = useState(() => typeof window !== 'undefined' && Boolean(window.turnstile))

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !ready || !container.current || !window.turnstile) return
    const id = window.turnstile.render(container.current, {
      sitekey: TURNSTILE_SITE_KEY,
      language: 'es',
      callback: (token: string) => onToken(token),
      'expired-callback': () => onToken(null),
      'error-callback': () => onToken(null),
    })
    widgetId.current = id
    return () => {
      window.turnstile?.remove(id)
      widgetId.current = null
    }
  }, [ready, onToken])

  // Un token sirve una sola vez: tras cada envío se pide uno nuevo.
  useEffect(() => {
    if (resetKey > 0 && widgetId.current && window.turnstile) {
      window.turnstile.reset(widgetId.current)
      onToken(null)
    }
  }, [resetKey, onToken])

  if (!TURNSTILE_SITE_KEY) return null
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="lazyOnload"
        onReady={() => setReady(true)}
      />
      <div ref={container} className="min-h-[65px]" />
    </>
  )
}
