/**
 * `/combos/[slug]` — ficha de un combo (README §35.3).
 *
 * Misma lógica que `/kits/[slug]` (precio, disponibilidad, JSON-LD, 404 si no está
 * visible). Si el slug es de un KIT, redirige a `/kits/[slug]`. En móvil lo primero es
 * título, precio, ahorro y botón; luego imagen y detalles, y una barra fija de compra
 * (ComboStickyBuyBar) cuando el bloque de compra sale de pantalla. Los productos se
 * agrupan por parte de la moto.
 */
import { notFound, permanentRedirect } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import type { Metadata } from 'next'
import { Bike, Check, ShieldCheck, Truck } from 'lucide-react'
import { kitPath } from '@h2r/domain'
import { Breadcrumbs } from '@/components/store/Breadcrumbs'
import { JsonLd } from '@/components/seo/JsonLd'
import { kitJsonLd } from '@/lib/structured-data'
import { canonical, NOINDEX_FOLLOW } from '@/lib/seo'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder'
import { formatCOP } from '@/components/store/PriceTag'
import { TrackEvent } from '@/components/analytics/TrackEvent'
import { toPesos } from '@/lib/analytics'
import { PRODUCT_REVIEWS_SHOWN, getCachedAllVisibleKits, getCachedCroSettings, getCachedKitBySlug, getCachedKitReviews } from '@/lib/cache'
import { ProductReviewsSection } from '@/components/store/reviews/ProductReviewsSection'
import { ShareProductButton } from '@/components/store/ShareProductButton'
import { BundleBenefits, BundleDeliveryInfo, BundlePolicies } from '@/components/store/BundleInfo'
import { AddComboButton } from '@/components/store/combos/AddComboButton'
import { ComboCard } from '@/components/store/combos/ComboCard'
import { ComboStickyBuyBar } from '@/components/store/combos/ComboStickyBuyBar'
import { comboPieceCount, comboSavingsPercent, groupComboParts } from '@/components/store/combos/combo-parts'
import type { KitSummary } from '@/lib/kits'

// Red de seguridad: los datos se invalidan por tag (lib/cache.ts, README §27).
export const revalidate = 86400

export async function generateStaticParams() {
  try {
    const combos = await getCachedAllVisibleKits('COMBO')
    return combos.map((c) => ({ slug: c.slug }))
  } catch (e) {
    console.error('[combos] no se pudo generar la lista estática de combos', e)
    return []
  }
}

interface PageProps {
  params: Promise<{ slug: string }>
}

async function loadCombo(slug: string): Promise<KitSummary | null> {
  try {
    return await getCachedKitBySlug(slug)
  } catch (e) {
    console.error('[combos] no se pudo leer el combo', e)
    return null
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const combo = await loadCombo(slug)
  if (!combo || combo.kind !== 'COMBO') return { title: 'Combo no encontrado', robots: NOINDEX_FOLLOW }

  const parts = groupComboParts(combo).map((p) => p.name).join(', ')
  return {
    title: combo.name,
    description: combo.description
      ?? `${combo.name}${combo.modelLabel ? ` para ${combo.modelLabel}` : ''}: ${parts}. Ahorra llevando el combo completo. Envío a toda Colombia.`,
    alternates: canonical(kitPath('COMBO', combo.slug)),
    robots: { index: combo.availableUnits > 0, follow: true },
  }
}

const TRUST = [
  { Icon: Truck, text: 'Envío a toda Colombia' },
  { Icon: ShieldCheck, text: 'Pago seguro' },
  { Icon: Check, text: 'Descuento aplicado en el carrito' },
]

export default async function ComboPage({ params }: PageProps) {
  const { slug } = await params
  const combo = await loadCombo(slug)
  if (!combo) notFound()
  if (combo.kind !== 'COMBO') permanentRedirect(kitPath(combo.kind, combo.slug))

  const [cro, reviews] = await Promise.all([getCachedCroSettings(), getCachedKitReviews(combo.id)])
  const parts = groupComboParts(combo)
  const percent = comboSavingsPercent(combo)
  const images = combo.items.flatMap((i) => (i.image ? [cloudinaryUrl(i.image, 'detail')] : []))
  const hasOwnImage = !combo.imageIsFallback && combo.imageDesktop

  let others: KitSummary[] = []
  try {
    const all = await getCachedAllVisibleKits('COMBO')
    const rest = all.filter((c) => c.id !== combo.id)
    // Primero los de la misma moto.
    others = [...rest.filter((c) => c.modelId && c.modelId === combo.modelId), ...rest.filter((c) => !c.modelId || c.modelId !== combo.modelId)].slice(0, 3)
  } catch {
    /* "otros combos" es opcional */
  }

  return (
    <div className="bg-white min-h-screen">
      <TrackEvent
        name="view_item"
        params={{ currency: 'COP', value: toPesos(combo.price), items: [{ item_id: combo.slug, item_name: combo.name, price: toPesos(combo.price), quantity: 1, item_list_name: 'combo' }] }}
      />
      <JsonLd
        data={kitJsonLd({ name: combo.name, slug: combo.slug, kind: 'COMBO', description: combo.description, price: combo.price, availableUnits: combo.availableUnits, images, rating: reviews.summary && reviews.summary.count >= cro.reviewsMinCount ? reviews.summary : null })}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-14">
        <Breadcrumbs singleLine items={[{ label: 'Inicio', href: '/' }, { label: 'Combos', href: '/combos' }, { label: combo.name }]} />

        {/* ── Encabezado ──
            Móvil: primero lo que decide la compra (título, precio, ahorro, botón), luego la imagen
            y después los detalles. Escritorio: imagen a la izquierda; compra y detalles a la derecha. */}
        <div className="mt-4 grid grid-cols-1 gap-6 lg:mt-5 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-6">
          {/* Compra */}
          <div id="combo-buy-box" className="order-1 lg:col-start-2 lg:row-start-1">
            {combo.modelLabel && (
              <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs sm:text-sm font-semibold text-sky-700">
                <Bike className="w-4 h-4" aria-hidden="true" />
                Para {combo.modelLabel}
              </p>
            )}
            <div className="mt-2 flex items-start justify-between gap-3">
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-gray-900">{combo.name}</h1>
              {/* Compartir y copiar el enlace del combo */}
              <ShareProductButton productName={combo.name} className="relative shrink-0" />
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl sm:text-4xl font-black tracking-tight text-gray-900">{formatCOP(combo.price)}</span>
              {combo.discountCents > 0 && (
                <span className="text-base text-gray-400 line-through">{formatCOP(combo.itemsTotal)}</span>
              )}
            </div>
            {combo.discountCents > 0 && (
              <p className="mt-2 inline-flex rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700">
                Ahorras {formatCOP(combo.discountCents)} llevando el combo completo
              </p>
            )}
            <p className="mt-2 text-xs text-gray-500">
              Comprando cada pieza por separado pagarías {formatCOP(combo.itemsTotal)}.
            </p>

            <AddComboButton combo={combo} size="lg" className="mt-4 w-full" />
            {combo.availableUnits <= 3 && (
              <p className="mt-2 text-center text-xs font-medium text-amber-600">
                Solo {combo.availableUnits} disponible{combo.availableUnits === 1 ? '' : 's'}
              </p>
            )}

            {/* Entrega estimada y costo de envío, como en la ficha de un producto */}
            <BundleDeliveryInfo kit={combo} cro={cro} className="mt-5" />
          </div>

          {/* Imagen */}
          <div className="order-2 relative aspect-[4/3] overflow-hidden rounded-2xl border border-gray-100 bg-gray-50 lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
            {hasOwnImage ? (
              <picture>
                <source media="(min-width: 768px)" srcSet={cloudinaryUrl(combo.imageDesktop!, 'detail')} />
                <img src={cloudinaryUrl(combo.imageMobile ?? combo.imageDesktop!, 'detail')} alt={combo.name} className="absolute inset-0 h-full w-full object-cover" />
              </picture>
            ) : (
              <div className={`absolute inset-0 grid gap-px bg-gray-100 ${combo.items.length > 1 ? 'grid-cols-2' : ''}`}>
                {combo.items.slice(0, 4).map((item) => (
                  <div key={item.productId} className="relative bg-white">
                    {item.image ? (
                      <Image src={cloudinaryUrl(item.image, 'detail')} alt={item.name} fill sizes="(max-width: 1024px) 50vw, 300px" className="object-contain p-4" />
                    ) : (
                      <ImagePlaceholder />
                    )}
                  </div>
                ))}
              </div>
            )}
            {percent > 0 && (
              <span className="absolute right-4 top-4 rounded-full bg-sky-500 px-3.5 py-1.5 text-sm font-black text-white shadow-sm">
                Ahorras {percent}%
              </span>
            )}
          </div>

          {/* Detalles */}
          <div className="order-3 lg:col-start-2 lg:row-start-2">
            <p className="text-sm text-gray-500">
              {comboPieceCount(combo)} piezas para {parts.length} {parts.length === 1 ? 'parte' : 'partes'} de la moto:{' '}
              {parts.map((p) => p.name).join(' · ')}
            </p>
            {combo.description && <p className="mt-3 text-gray-600 leading-relaxed">{combo.description}</p>}
            <ul className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2">
              {TRUST.map(({ Icon, text }) => (
                <li key={text} className="flex items-center gap-2 text-xs text-gray-500">
                  <Icon className="w-4 h-4 shrink-0 text-sky-500" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
            <BundleBenefits kit={combo} className="mt-6" />
            <BundlePolicies cro={cro} className="mt-6" />
          </div>
        </div>

        {/* ── Qué incluye, parte por parte ── */}
        <section className="mt-14" aria-labelledby="combo-incluye">
          <h2 id="combo-incluye" className="text-2xl font-bold text-gray-900">Qué incluye, parte por parte</h2>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
            {parts.map((part, index) => (
              <div key={part.name} className="rounded-2xl border border-gray-200 overflow-hidden">
                <div className="flex items-center gap-3 bg-gray-50 px-5 py-3 border-b border-gray-100">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black text-xs font-black text-sky-300">
                    {index + 1}
                  </span>
                  <h3 className="font-bold text-gray-900">{part.name}</h3>
                </div>
                <ul className="divide-y divide-gray-100">
                  {part.items.map((item) => (
                    <li key={item.productId} className="flex items-center gap-4 px-5 py-4">
                      <Link href={`/producto/${item.slug}`} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                        {item.image ? (
                          <Image src={cloudinaryUrl(item.image, 'thumbnail')} alt={item.name} fill sizes="64px" className="object-contain p-1" />
                        ) : (
                          <ImagePlaceholder />
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/producto/${item.slug}`} className="line-clamp-2 text-sm font-semibold text-gray-900 hover:text-sky-600">
                          {item.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-gray-400">
                          SKU {item.sku}{item.quantity > 1 && ` · ${item.quantity} unidades`}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-medium text-gray-700">{formatCOP(item.price * item.quantity)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <ProductReviewsSection
          kitId={combo.id}
          noun="combo"
          productName={combo.name}
          summary={reviews.summary}
          latest={reviews.latest}
          fallback={reviews.fallback}
          shownLimit={PRODUCT_REVIEWS_SHOWN}
        />

        {others.length > 0 && (
          <section className="mt-16" aria-labelledby="otros-combos">
            <div className="mb-6 flex items-baseline justify-between">
              <h2 id="otros-combos" className="text-2xl font-bold text-gray-900">Otros combos</h2>
              <Link href="/combos" className="text-sm font-semibold text-sky-600 hover:text-sky-700">Ver todos →</Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {others.map((c) => <ComboCard key={c.id} combo={c} />)}
            </div>
          </section>
        )}
      </div>
      <ComboStickyBuyBar combo={combo} targetId="combo-buy-box" />
    </div>
  )
}
