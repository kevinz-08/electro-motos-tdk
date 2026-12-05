'use client'

/**
 * Comportamiento de la mini card fija de compra en móvil (la usan StickyBuyBar del
 * producto y ComboStickyBuyBar del combo).
 *
 * - `visible`: false mientras el bloque de compra real (`targetId`) está completo en
 *   pantalla —nunca hay dos botones a la vez— y true en cuanto sale, hacia arriba o abajo.
 * - Publica el alto de la barra en `--buy-bar-height` (el botón de WhatsApp sube) y lo
 *   reserva al final del `body` para que el pie de página no quede tapado.
 */
import { useEffect, useRef, useState } from 'react'

export function useStickyBuyBar(targetId: string) {
  const [visible, setVisible] = useState(false)
  const [height, setHeight] = useState(0)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const target = document.getElementById(targetId)
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      // Oculta solo con el bloque entero en pantalla: asomando a medias, el
      // botón real todavía no se puede usar bien.
      ([entry]) => setVisible(entry!.intersectionRatio < 0.99),
      // -64px: el navbar fijo (h-16) tapa esa franja superior.
      { threshold: [0, 0.99, 1], rootMargin: '-64px 0px 0px 0px' },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [targetId])

  // Alto real de la barra (0 en escritorio, donde está oculta con CSS).
  useEffect(() => {
    const bar = barRef.current
    if (!bar || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeight(bar.offsetHeight))
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    document.body.style.paddingBottom = `${height}px`
    return () => {
      document.body.style.paddingBottom = ''
    }
  }, [height])

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--buy-bar-height', `${visible ? height : 0}px`)
    return () => {
      root.style.removeProperty('--buy-bar-height')
    }
  }, [visible, height])

  return { visible, barRef }
}

/** Clases comunes del contenedor de la barra (solo móvil). */
export function stickyBarClassName(visible: boolean): string {
  return `md:hidden fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-t border-gray-200 bg-white px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.1)] transition-transform duration-200 ${
    visible ? 'translate-y-0' : 'translate-y-full pointer-events-none'
  }`
}
