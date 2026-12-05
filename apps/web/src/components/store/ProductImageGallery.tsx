'use client'

/**
 * Galería de imágenes para la página de detalle de producto.
 *
 * Comportamiento:
 *   - Muestra hasta 6 imágenes (MAX_PRODUCT_IMAGES) del producto.
 *   - Imagen principal grande con fade-in al cambiar.
 *   - Botones ← → sobre la imagen principal para navegar (visible si hay >1 imagen).
 *   - En táctil, deslizar la imagen principal a los lados cambia de foto.
 *   - Botón de compartir en la esquina superior derecha de la imagen.
 *   - Fila de miniaturas debajo; la activa tiene borde azul claro.
 *   - Si el producto no tiene imágenes muestra un placeholder SVG.
 *
 * Se usa en /producto/[slug]/page.tsx (Server Component) pasando
 * las URLs de imágenes como prop string[].
 */
import { useState, useCallback, useRef } from 'react'
import Image from 'next/image'
import { MAX_PRODUCT_IMAGES } from '@h2r/domain'
import { ShareProductButton } from './ShareProductButton'
import { cloudinaryUrl, IMAGE_BLUR_PLACEHOLDER } from '@/lib/cloudinary'

/** Desplazamiento horizontal mínimo para que un gesto cambie de imagen. */
const SWIPE_THRESHOLD_PX = 40

interface Props {
  images: string[]
  productName: string
}

export function ProductImageGallery({ images, productName }: Props) {
  const imgs = images.slice(0, MAX_PRODUCT_IMAGES)
  const [current, setCurrent] = useState(0)
  // Key para forzar re-render y activar animate-fadeIn al cambiar de imagen
  const [fadeKey, setFadeKey] = useState(0)

  const goTo = useCallback((index: number) => {
    if (index === current) return
    setCurrent(index)
    setFadeKey(k => k + 1)
  }, [current])

  const prev = useCallback(() => {
    goTo((current - 1 + imgs.length) % imgs.length)
  }, [current, imgs.length, goTo])

  const next = useCallback(() => {
    goTo((current + 1) % imgs.length)
  }, [current, imgs.length, goTo])

  // ── Swipe táctil ──────────────────────────────────────────────────────────
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    // Con dos dedos es un zoom, no un swipe.
    touchStart.current = t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    const t = e.changedTouches[0]
    if (!start || !t || imgs.length < 2) return
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    // Solo cuenta si el gesto es claramente horizontal: evita robar el scroll vertical.
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) return
    if (dx < 0) next()
    else prev()
  }

  // ── Sin imágenes ──────────────────────────────────────────────────────────
  if (imgs.length === 0) {
    return (
      <div className="aspect-square bg-gray-50 rounded-2xl border border-gray-100 flex items-center justify-center text-gray-300">
        <svg className="w-24 h-24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </div>
    )
  }

  const hasMultiple = imgs.length > 1

  return (
    <div className="flex flex-col gap-3">

      {/* ── Imagen principal ─────────────────────────────────────────── */}
      <div className="relative">
        {/* Fuera del recuadro: su menú no se recorta ni dispara el swipe. */}
        <ShareProductButton productName={productName} className="absolute right-3 top-3 z-30" />
        <div
          className="relative aspect-square bg-gray-50 rounded-2xl border border-gray-100 overflow-hidden touch-pan-y touch-pinch-zoom"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onTouchCancel={() => { touchStart.current = null }}
        >

          {/* Imagen con fade-in SOLO al cambiar (fadeKey > 0). La primera pintura va sin
              animación: una imagen que arranca en opacidad 0 no cuenta como candidata a
              LCP, y entonces Chrome tomaba como LCP el aviso de cookies que aparece tras
              hidratar (render delay de 2,4 s en producción, H-36). */}
          <Image
            key={fadeKey}
            src={cloudinaryUrl(imgs[current], 'detail')}
            alt={`${productName} — imagen ${current + 1}`}
            fill
            className={`object-contain p-6${fadeKey > 0 ? ' animate-fadeIn' : ''}`}
            sizes="(max-width: 768px) 100vw, 50vw"
            // Next 16 depreca `priority`: la imagen inicial es el LCP de la ficha, así que
            // carga eager y con prioridad alta; al cambiar de imagen ya no hace falta.
            loading="eager"
            fetchPriority={fadeKey === 0 ? 'high' : 'auto'}
            placeholder="blur"
            blurDataURL={IMAGE_BLUR_PLACEHOLDER}
          />

          {/* Botones de navegación (solo con >1 imagen) */}
          {hasMultiple && (
            <>
              <button
                onClick={prev}
                aria-label="Imagen anterior"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white shadow-md border border-gray-100 flex items-center justify-center text-gray-500 hover:text-gray-900 hover:shadow-lg active:scale-90 transition-all"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                onClick={next}
                aria-label="Imagen siguiente"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white shadow-md border border-gray-100 flex items-center justify-center text-gray-500 hover:text-gray-900 hover:shadow-lg active:scale-90 transition-all"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </>
          )}

          {/* Indicador de posición (puntitos en la parte inferior) */}
          {hasMultiple && (
            <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 pointer-events-none">
              {imgs.map((_, i) => (
                <span
                  key={i}
                  className={`block h-1.5 rounded-full transition-all duration-300 ${i === current ? 'w-5 bg-gray-700' : 'w-1.5 bg-gray-300'}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Miniaturas ───────────────────────────────────────────────── */}
      {hasMultiple && (
        // 6 columnas fijas: con 6 fotos siempre caben en el ancho del celular (se encogen)
        // y en escritorio no pasan de 80 px.
        <div className="grid grid-cols-6 gap-1.5 md:gap-2 max-w-[33rem]">
          {imgs.map((img, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              aria-label={`Ver imagen ${i + 1}`}
              className={`relative aspect-square w-full max-w-20 rounded-xl overflow-hidden border-2 transition-all duration-200 ${
                i === current
                  ? 'border-sky-400 shadow-sm'
                  : 'border-gray-100 hover:border-gray-300'
              }`}
            >
              <Image
                src={cloudinaryUrl(img, 'thumbnail')}
                alt={`${productName} — miniatura ${i + 1}`}
                fill
                className="object-contain p-1.5 md:p-2"
                sizes="80px"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
