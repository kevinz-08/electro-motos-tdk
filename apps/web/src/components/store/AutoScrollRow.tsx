'use client'

/**
 * Fila que en móvil (< 768 px) se desliza con el dedo y además avanza sola, una
 * tarjeta a la vez (README §33). Desde 768 px no se mueve: el layout de
 * escritorio lo define quien la usa con clases `md:` en `className`.
 *
 * Cada hijo directo es un ítem y debe ser `relative`: sin ancestro posicionado,
 * el `sr-only` de PriceTag escapa del recorte y ensancha la página en móvil.
 */
import { useEffect, useRef, type ReactNode } from 'react'

/** Tiempo entre avances automáticos (ms). */
const AUTO_INTERVAL = 3500
/** Pausa tras soltar la fila (ms). */
const RESUME_DELAY = 4000

export function AutoScrollRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = trackRef.current
    if (!el) return

    const mobile = window.matchMedia('(max-width: 767px)')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let touching = false
    let inView = false
    let resumeAt = 0

    const hold = () => { touching = true }
    const release = () => {
      touching = false
      resumeAt = Date.now() + RESUME_DELAY
    }
    const postpone = () => { resumeAt = Date.now() + RESUME_DELAY }

    el.addEventListener('touchstart', hold, { passive: true })
    el.addEventListener('touchend', release, { passive: true })
    el.addEventListener('touchcancel', release, { passive: true })
    el.addEventListener('wheel', postpone, { passive: true })
    el.addEventListener('pointerdown', postpone, { passive: true })

    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting }, { threshold: 0.5 })
    observer.observe(el)

    const timer = setInterval(() => {
      if (!mobile.matches || reducedMotion.matches || document.hidden) return
      if (!inView || touching || Date.now() < resumeAt) return
      if (el.querySelector(':focus-visible')) return
      if (el.scrollWidth <= el.clientWidth) return

      const [first, second] = el.children as HTMLCollectionOf<HTMLElement>
      if (!second) return

      // Solo se desplaza la fila (nunca `scrollIntoView`, que movería la página).
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8
      if (atEnd) el.scrollTo({ left: 0, behavior: 'smooth' })
      else el.scrollBy({ left: second.offsetLeft - first.offsetLeft, behavior: 'smooth' })
    }, AUTO_INTERVAL)

    return () => {
      clearInterval(timer)
      observer.disconnect()
      el.removeEventListener('touchstart', hold)
      el.removeEventListener('touchend', release)
      el.removeEventListener('touchcancel', release)
      el.removeEventListener('wheel', postpone)
      el.removeEventListener('pointerdown', postpone)
    }
  }, [])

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
