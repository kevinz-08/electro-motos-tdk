/**
 * Landing page principal — tienda H2R.
 *
 * Secciones (de arriba a abajo):
 *   1. HERO — Carrusel full-screen con CTA principal + explorar
 *   2. TRUST BAR — Sellos de confianza con iconos SVG (franja delgada en móvil)
 *   3. PRODUCTOS DESTACADOS — 4 productos in-stock (2 × 2 en móvil)
 *   4. CATEGORÍAS — Grid horizontal de categorías con imágenes
 *   5. KITS PARA MOTOS — hasta 4 kits: carrusel en móvil, filas en escritorio (se administran en /admin/kits)
 *   6. MARCAS — 8 logos de marcas aliadas, cada uno enlaza al buscador
 *   7. VENDEDOR VERIFICADO — sellos de Mercado Libre y Addi
 *   8. SOCIAL PROOF — Reseñas reales de ProductReview (no se pinta si no hay ninguna)
 *   8b. INTRO — el <h1> de la página (marca + qué vende)
 *   9. FAQ — Acordeón de preguntas frecuentes
 *   10. CTA FINAL — Sección combinada de contacto directo
 */
import Link from 'next/link'
import { AutoScrollRow } from '@/components/store/AutoScrollRow'
import { FeaturedProducts } from '@/components/store/FeaturedProducts'
import { HeroBannerCarousel } from '@/components/store/HeroBannerCarousel'
import { HomeIntro } from '@/components/store/HomeIntro'
import { PromoModal } from '@/components/store/PromoModal'
import { TrustBadges } from '@/components/store/TrustBadges'
import { CategoryGrid } from '@/components/store/CategoryGrid'
import { KitFeatureRow } from '@/components/store/KitFeatureRow'
import { BrandsShowcase } from '@/components/store/BrandsShowcase'
import { VerifiedSellerBadges } from '@/components/store/VerifiedSellerBadges'
import { SocialProof } from '@/components/store/SocialProof'
import { CtaMidSection } from '@/components/store/CtaMidSection'
import { FAQ } from '@/components/store/FAQ'
import { JsonLd } from '@/components/seo/JsonLd'
import { faqPageJsonLd } from '@/lib/structured-data'
import { buildFaqItems } from '@/lib/faq'
import { ComboCard } from '@/components/store/combos/ComboCard'
import { getCachedFeaturedProducts, getCachedHomeCategories, getCachedHeroBanners, getCachedPromoModal, getCachedCroSettings, getCachedStoreFacts, getCachedAllVisibleKits } from '@/lib/cache'

export default async function HomePage() {
  const [featuredProducts, categories, heroBanners, promo, cro, facts, allKits, allCombos] = await Promise.all([
    getCachedFeaturedProducts(),
    getCachedHomeCategories(),
    getCachedHeroBanners(),
    getCachedPromoModal(),
    getCachedCroSettings(),
    getCachedStoreFacts(),
    // Complemento opcional: si falla (p. ej. migración sin aplicar) la home se sirve sin la sección.
    getCachedAllVisibleKits().catch((e) => {
      console.error('[home] no se pudieron leer los kits', e)
      return []
    }),
    getCachedAllVisibleKits('COMBO').catch((e) => {
      console.error('[home] no se pudieron leer los combos', e)
      return []
    }),
  ])
  const homeKits = allKits.slice(0, 4)
  const homeCombos = allCombos.slice(0, 3)
  const faqItems = buildFaqItems({
    freeShippingThreshold: cro.freeShippingThreshold,
    cutoffHour: cro.shippingCutoffHour,
    cashOnDelivery: facts.cashOnDelivery,
  })

  const banners = heroBanners.map((b) => ({
    id: b.id,
    desktopSrc: b.desktopImageUrl,
    mobileSrc: b.mobileImageUrl,
    alt: b.altText,
    cta: { label: b.ctaLabel, href: b.ctaUrl },
  }))

  return (
    <>
      {/* Pop-up promocional — se administra en /admin/promocion (README §25.1) */}
      {promo && <PromoModal promo={promo} />}

      {/* 1. Hero carrusel con CTA — banners administrables desde /admin/banners */}
      <HeroBannerCarousel banners={banners} />

      {/* 2. Sellos de confianza — franja delgada pegada al hero (README §33) */}
      <TrustBadges />

      {/* 3. Productos destacados — primera sección de contenido */}
      {featuredProducts.length > 0 && (
        <section className="py-12 md:py-20 px-4 bg-white border-b border-gray-100">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-end justify-between mb-6 md:mb-10">
              <div>
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
                  Productos destacados
                </h2>
                <p className="text-gray-500 mt-2 text-sm">
                  Los repuestos más buscados por nuestros clientes
                </p>
              </div>
              <Link
                href="/catalogo?showAll=true"
                className="hidden sm:inline-flex items-center gap-1 text-sky-600 font-semibold hover:text-sky-700 text-sm transition-colors"
              >
                Ver todo
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
            {/* El servidor cachea 12 candidatos y el navegador baraja 4 (README §27 y §33). */}
            <FeaturedProducts products={featuredProducts} />
            <div className="mt-6 text-center sm:hidden">
              <Link
                href="/catalogo?showAll=true"
                className="inline-flex items-center gap-1 text-sky-600 font-semibold hover:text-sky-700 text-sm transition-colors"
              >
                Ver todos los productos
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 4. Categorías */}
      {categories.length > 0 && <CategoryGrid categories={categories} />}

      {/* 5. Kits para motos — hasta 4; carrusel en móvil, filas en escritorio; sin kits visibles no se pinta */}
      {homeKits.length > 0 && (
        <section className="py-12 md:py-20 px-4 bg-gray-50 border-t border-gray-100">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-end justify-between mb-6 md:mb-10">
              <div>
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
                  Conoce los Kits para Motos
                </h2>
                <p className="text-gray-500 mt-2 text-sm">
                  Repuestos armados para el mantenimiento de tu moto, con precio especial
                </p>
              </div>
              <Link
                href="/kits"
                className="hidden sm:inline-flex items-center gap-1 text-sky-600 font-semibold hover:text-sky-700 text-sm transition-colors"
              >
                Ver todos los kits
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
            <AutoScrollRow className="md:flex-col md:gap-6">
              {homeKits.map((kit, i) => (
                <div key={kit.id} className="relative shrink-0 snap-start w-[72vw] max-w-[320px] md:w-auto md:max-w-none [&>*]:h-full">
                  <KitFeatureRow kit={kit} reverse={i % 2 === 1} />
                </div>
              ))}
            </AutoScrollRow>
            <div className="mt-6 text-center sm:hidden">
              <Link
                href="/kits"
                className="inline-flex items-center gap-1 text-sky-600 font-semibold hover:text-sky-700 text-sm transition-colors"
              >
                Ver todos los kits
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 5b. Combos (README §35.3) — solo si hay combos visibles */}
      {homeCombos.length > 0 && (
        <section className="py-12 md:py-20 px-4 bg-white border-t border-gray-100">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-end justify-between mb-6 md:mb-10">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">Ahorra por partes</p>
                <h2 className="mt-1 text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">Combos para tu moto</h2>
                <p className="text-gray-500 mt-2 text-sm">Repuestos para distintas partes de una misma moto, con descuento por llevarlos juntos</p>
              </div>
              <Link href="/combos" className="hidden sm:inline-flex items-center gap-1 text-sky-600 font-semibold hover:text-sky-700 text-sm transition-colors">
                Ver todos los combos →
              </Link>
            </div>
            <AutoScrollRow className="md:grid md:grid-cols-3 md:gap-5">
              {homeCombos.map((combo) => (
                <div key={combo.id} className="relative shrink-0 snap-start w-[80vw] max-w-[340px] md:w-auto md:max-w-none [&>*]:h-full">
                  <ComboCard combo={combo} />
                </div>
              ))}
            </AutoScrollRow>
            <div className="mt-6 text-center sm:hidden">
              <Link href="/combos" className="inline-flex items-center gap-1 text-sky-600 font-semibold hover:text-sky-700 text-sm transition-colors">
                Ver todos los combos →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 6. Marcas aliadas — logos que enlazan al buscador del catálogo (README §30) */}
      <BrandsShowcase />

      {/* 7. Vendedor verificado en Mercado Libre y Addi (README §31) */}
      <VerifiedSellerBadges variant="banner" />

      {/* 8. Social proof (testimonios + stats) */}
      <SocialProof />

      {/* 8b. <h1> de la home — presentación de la tienda, antes de las preguntas (README §33) */}
      <HomeIntro />

      {/*
        9. FAQ — el acordeón visible y su FAQPage salen del mismo array
        (`faqItems`), así que el marcado no puede contradecir lo que se ve.
      */}
      <JsonLd data={faqPageJsonLd(faqItems)} />
      <FAQ items={faqItems} />

      {/* 10. CTA final combinado */}
      <CtaMidSection />
    </>
  )
}
