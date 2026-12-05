'use client'

/**
 * Fila que en móvil (< 768 px) se desliza con el dedo y además avanza sola, una
 * tarjeta a la vez (README §33; lógica en `useAutoScroll`). Desde 768 px no se mueve: el layout de
 * escritorio lo define quien la usa con clases `md:` en `className`.
 *
 * Cada hijo directo es un ítem y debe ser `relative`: sin ancestro posicionado,
 * el `sr-only` de PriceTag escapa del recorte y ensancha la página en móvil.
 */
import { useRef, type ReactNode } from 'react'
import { useAutoScroll } from '@/lib/use-auto-scroll'

export function AutoScrollRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  const trackRef = useRef<HTMLDivElement>(null)
  useAutoScroll(trackRef)

  return (
    <div
      ref={trackRef}
      // En móvil la fila llega hasta los bordes de la pantalla (`-mx-4` anula el `px-4` de la sección).
      className={`flex gap-4 overflow-x-auto scrollbar-hide snap-x snap-mandatory -mx-4 px-4 scroll-px-4 pb-2 md:mx-0 md:px-0 md:pb-0 md:overflow-visible md:snap-none ${className}`}
    >
      {children}
    </div>
  )
}
