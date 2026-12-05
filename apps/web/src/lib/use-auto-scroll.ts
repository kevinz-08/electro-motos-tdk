'use client'

/**
 * Avance automático de una fila deslizable en móvil (< 768 px), una tarjeta a la vez
 * (README §33). Lo usan AutoScrollRow (kits y combos de la home) y las reseñas de la ficha.
 *
 * Se pausa mientras el usuario toca la fila (y `RESUME_DELAY` después de soltar), cuando la
 * fila no está en pantalla, con la pestaña oculta, con foco de teclado dentro, con
 * "reducir movimiento" activado o cuando `enabled` es false. Al llegar al final vuelve al inicio.
 * En escritorio no hace nada: ahí el layout lo define quien lo usa.
 */
import { useEffect, type RefObject } from 'react'

/** Pausa tras soltar la fila (ms). */
const RESUME_DELAY = 4000

export function useAutoScroll(
  ref: RefObject<HTMLElement | null>,
  { intervalMs = 3500, enabled = true }: { intervalMs?: number; enabled?: boolean } = {},
) {
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return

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

    const observer = new IntersectionObserver(([entry]) => { inView = entry!.isIntersecting }, { threshold: 0.5 })
    observer.observe(el)

    const timer = setInterval(() => {
      if (!mobile.matches || reducedMotion.matches || document.hidden) return
      if (!inView || touching || Date.now() < resumeAt) return
      if (el.querySelector(':focus-visible')) return
      if (el.scrollWidth <= el.clientWidth) return

      const [first, second] = el.children as HTMLCollectionOf<HTMLElement>
      if (!first || !second) return

      // Solo se desplaza la fila (nunca `scrollIntoView`, que movería la página).
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8
      if (atEnd) el.scrollTo({ left: 0, behavior: 'smooth' })
      else el.scrollBy({ left: second.offsetLeft - first.offsetLeft, behavior: 'smooth' })
    }, intervalMs)

    return () => {
      clearInterval(timer)
      observer.disconnect()
      el.removeEventListener('touchstart', hold)
      el.removeEventListener('touchend', release)
      el.removeEventListener('touchcancel', release)
      el.removeEventListener('wheel', postpone)
      el.removeEventListener('pointerdown', postpone)
    }
  }, [ref, intervalMs, enabled])
}
