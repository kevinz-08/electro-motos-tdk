/**
 * `/kits/[slug]` — ficha de un kit (docs/seo/plan-kits.md, Fase 4 ítem 8).
 *
 * Mismo criterio que `/producto/[slug]`: `generateStaticParams` solo prerenderiza
 * kits visibles (activos, con disponibilidad); un kit sin stock responde 404 en
 * vez de quedar indexado sin poder comprarse.
 */
import { notFound, permanentRedirect } from 'next/navigation'
import { kitPath } from '@h2r/domain'
import Link from 'next/link'
import Image from 'next/image'
import type { Metadata } from 'next'
import { Breadcrumbs } from '@/components/store/Breadcrumbs'
import { JsonLd } from '@/components/seo/JsonLd'
import { kitJsonLd } from '@/lib/structured-data'
import { canonical, NOINDEX_FOLLOW } from '@/lib/seo'
import { cloudinaryUrl } from '@/lib/cloudinary'
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder'
import { KitCard } from '@/components/store/KitCard'
import { TrackEvent } from '@/components/analytics/TrackEvent'
import { toPesos } from '@/lib/analytics'
import { PRODUCT_REVIEWS_SHOWN, getCachedAllVisibleKits, getCachedCroSettings, getCachedKitBySlug, getCachedKitReviews } from '@/lib/cache'
import { ProductReviewsSection } from '@/components/store/reviews/ProductReviewsSection'
import { ShareProductButton } from '@/components/store/ShareProductButton'
import { BundleBenefits, BundleDeliveryInfo, BundlePolicies } from '@/components/store/BundleInfo'

// Red de seguridad: los datos se invalidan por tag (lib/cache.ts, README §27).
export const revalidate = 86400

export async function generateStaticParams() {
  // Sin la tabla (migración aún no aplicada) el build no debe caerse: se
  // prerenderiza sin kits y la ruta cae a render dinámico hasta que existan.
  try {
    const kits = await getCachedAllVisibleKits()
    return kits.map((k) => ({ slug: k.slug }))
  } catch (e) {
    console.error('[kits] no se pudo generar la lista estática de kits', e)
    return []
  }
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  let kit: Awaited<ReturnType<typeof getCachedKitBySlug>> = null
  try {
    kit = await getCachedKitBySlug(slug)
  } catch {
    /* sin la tabla aún: se trata como "no encontrado" */
  }
  if (!kit || kit.kind !== 'KIT') return { title: 'Kit no encontrado', robots: NOINDEX_FOLLOW }

  const items = kit.items.map((i) => i.name).join(', ')
  return {
    title: kit.name,
    description: kit.description ?? `${kit.name}: ${items}. Precio total y envío a toda Colombia.`,
    alternates: canonical(`/kits/${kit.slug}`),
    robots: { index: kit.availableUnits > 0, follow: true },
  }
}

export default async function KitPage({ params }: PageProps) {
  const { slug } = await params
  let kit: Awaited<ReturnType<typeof getCachedKitBySlug>> = null
  try {
    kit = await getCachedKitBySlug(slug)
  } catch (e) {
    console.error('[kits] no se pudo leer el kit', e)
  }
  if (!kit) notFound()
  // Un combo abierto por /kits/... va a su ruta: una sola URL por contenido.
  if (kit.kind !== 'KIT') permanentRedirect(kitPath(kit.kind, kit.slug))

  const [cro, reviews] = await Promise.all([getCachedCroSettings(), getCachedKitReviews(kit.id)])
  const images = kit.items.flatMap((i) => (i.image ? [cloudinaryUrl(i.image, 'detail')] : []))

  return (
    <div className="bg-white min-h-screen">
      <TrackEvent
        name="view_item"
        params={{ currency: 'COP', value: toPesos(kit.price), items: [{ item_id: kit.slug, item_name: kit.name, price: toPesos(kit.price), quantity: 1, item_list_name: 'kit' }] }}
      />
      {/* El BreadcrumbList lo emite el componente <Breadcrumbs> de abajo: no se duplica aquí. */}
      <JsonLd
        data={kitJsonLd({ name: kit.name, slug: kit.slug, description: kit.description, price: kit.price, availableUnits: kit.availableUnits, images, rating: reviews.summary && reviews.summary.count >= cro.reviewsMinCount ? reviews.summary : null })}
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Breadcrumbs items={[{ label: 'Inicio', href: '/' }, { label: 'Kits', href: '/kits' }, { label: kit.name }]} />

        <div className="mt-6 flex items-start justify-between gap-3">
          <h1 className="text-3xl font-black text-gray-900 tracking-tight">{kit.name}</h1>
          {/* Compartir y copiar el enlace del kit */}
          <ShareProductButton productName={kit.name} className="relative shrink-0" />
        </div>
        {kit.description && <p className="mt-3 max-w-2xl text-gray-600 leading-relaxed">{kit.description}</p>}

        {/* El cuadro de compra (precio + agregar) va arriba; lo que incluye, debajo. */}
        <div className="mt-6 max-w-md">
          <KitCard kit={kit} />
          <BundleDeliveryInfo kit={kit} cro={cro} className="mt-4" />
        </div>

        <h2 className="mt-10 text-lg font-bold text-gray-900">Incluye</h2>
        <ul className="mt-4 divide-y divide-gray-100 border-y border-gray-100">
          {kit.items.map((item) => (
            <li key={item.productId} className="flex items-center gap-4 py-4">
              <Link href={`/producto/${item.slug}`} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                {item.image ? (
                  <Image src={cloudinaryUrl(item.image, 'thumbnail')} alt={item.name} fill sizes="64px" className="object-contain p-1" />
                ) : (
                  <ImagePlaceholder />
                )}
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/producto/${item.slug}`} className="font-semibold text-gray-900 hover:text-sky-600">
                  {item.name}
                </Link>
                <p className="text-xs text-gray-400">SKU: {item.sku} · Cantidad: {item.quantity}</p>
              </div>
              <p className="shrink-0 text-sm text-gray-500">{(item.price * item.quantity / 100).toLocaleString('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 })}</p>
            </li>
          ))}
        </ul>

        <BundleBenefits kit={kit} className="mt-10" />
        <BundlePolicies cro={cro} className="mt-8 max-w-2xl" />

        <ProductReviewsSection
          kitId={kit.id}
          noun="kit"
          productName={kit.name}
          summary={reviews.summary}
          latest={reviews.latest}
          fallback={reviews.fallback}
          shownLimit={PRODUCT_REVIEWS_SHOWN}
        />
      </div>
    </div>
  )
}
