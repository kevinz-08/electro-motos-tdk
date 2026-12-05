/**
 * Datos y serialización de los sitemaps segmentados — Fase 1 (docs/seo/).
 *
 * Antes había un único `/sitemap.xml` con 128 URLs que mezclaba productos con
 * `/auth/login` y `/auth/register` (ambas `noindex`), dejaba fuera las páginas
 * legales y `/contacto`, y excluía los productos sin stock.
 *
 * Ahora `/sitemap.xml` es un ÍNDICE que apunta a tres sitemaps:
 *
 *   /sitemap-paginas.xml      home, catálogo, contacto, sobre nosotros, garantías y legales
 *   /sitemap-categorias.xml   una URL por categoría con productos
 *   /sitemap-productos.xml    una URL por producto activo
 *   /sitemap-modelos.xml      hubs de modelo y sus categorías (Fase 2)
 *   /sitemap-kits.xml         kits visibles (Fase 4 ítem 8)
 *   /sitemap-combos.xml       combos visibles (README §35.3)
 *   /sitemap-guias.xml        guías de mantenimiento publicadas y páginas de sus revisores (Fase 5)
 *
 * Cuando existan las guías (Fase 5) se añaden como un segmento nuevo sin tocar
 * los existentes.
 *
 * Reglas aplicadas:
 *   - Solo entran URLs indexables. Nada que lleve `noindex`.
 *   - `lastmod` siempre real, tomado de `updatedAt` en la base de datos. Las
 *     páginas estáticas no llevan `lastmod`: no hay un dato honesto que poner.
 *   - Los productos sin stock SÍ entran: la URL existe, responde 200 y su
 *     JSON-LD declara `OutOfStock`. Sacarlos del sitemap solo les quitaba
 *     señales.
 *   - Los productos borrados (`deletedAt`) e inactivos NO entran.
 *   - Las categorías sin productos NO entran.
 */
import { unstable_cache } from 'next/cache'
import { prisma } from '@h2r/database'
import { absoluteUrl } from '@/lib/seo'
import { getCachedModelHub, getCachedPublishableModels, getCachedAllVisibleKits, getCachedPublishedGuideEntries, getCachedPublishedPriceIndex } from '@/lib/cache'
import { kitPath, type KitKind } from '@h2r/domain'
import { PRICE_INDEX_PATH } from '@/lib/price-index'
import { CACHE_TAGS } from '@/lib/cache-tags'

export interface SitemapEntry {
  url: string
  /** Date, o string ISO cuando la entrada viene de la caché (JSON). */
  lastModified?: Date | string
  changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never'
  priority?: number
}

// ── Segmentos ────────────────────────────────────────────────────────────────

/** Páginas fijas indexables. Las rutas `noindex` (auth, carrito, checkout) no están. */
export function getStaticEntries(): SitemapEntry[] {
  return [
    { url: absoluteUrl('/'), changeFrequency: 'daily', priority: 1.0 },
    { url: absoluteUrl('/catalogo'), changeFrequency: 'daily', priority: 0.9 },
    { url: absoluteUrl('/kits'), changeFrequency: 'weekly', priority: 0.7 },
    { url: absoluteUrl('/combos'), changeFrequency: 'weekly', priority: 0.7 },
    { url: absoluteUrl('/contacto'), changeFrequency: 'monthly', priority: 0.5 },
    { url: absoluteUrl('/sobre-nosotros'), changeFrequency: 'monthly', priority: 0.5 },
    { url: absoluteUrl('/por-que-comprar-en-h2r'), changeFrequency: 'monthly', priority: 0.5 },
    { url: absoluteUrl('/garantias'), changeFrequency: 'monthly', priority: 0.5 },
    { url: absoluteUrl('/legal/terminos-y-condiciones'), changeFrequency: 'yearly', priority: 0.3 },
    { url: absoluteUrl('/legal/politica-de-envios'), changeFrequency: 'yearly', priority: 0.4 },
    { url: absoluteUrl('/legal/politica-de-cambios'), changeFrequency: 'yearly', priority: 0.4 },
    { url: absoluteUrl('/legal/politica-de-privacidad'), changeFrequency: 'yearly', priority: 0.3 },
  ]
}

/**
 * Una entrada por categoría que tenga al menos un producto publicable.
 *
 * Hoy la categoría vive en un query param (`/catalogo?category=<slug>`); es la
 * única URL de categoría que existe. En la Fase 2 pasa a ruta propia con 301 y
 * aquí solo cambia la forma de la URL.
 *
 * `lastModified` = el producto modificado más recientemente en esa categoría.
 */
async function buildCategoryEntries(): Promise<SitemapEntry[]> {
  const categories = await prisma.category.findMany({
    select: { slug: true, id: true, parentId: true },
  })

  const grouped = await prisma.product.groupBy({
    by: ['categoryId'],
    where: { isActive: true, deletedAt: null },
    _count: { _all: true },
    _max: { updatedAt: true },
  })

  const statsByCategory = new Map(
    grouped.map((g) => [g.categoryId, { count: g._count._all, lastMod: g._max.updatedAt }]),
  )

  // Una categoría padre no tiene productos propios: los suma de sus hijas. Sin
  // esto las cinco categorías padre (enlazadas desde el home y el footer, e
  // indexables) no entraban al sitemap.
  for (const c of categories) {
    if (!c.parentId) continue
    const child = statsByCategory.get(c.id)
    if (!child) continue
    const parent = statsByCategory.get(c.parentId) ?? { count: 0, lastMod: null }
    statsByCategory.set(c.parentId, {
      count: parent.count + child.count,
      lastMod: !parent.lastMod || (child.lastMod && child.lastMod > parent.lastMod) ? child.lastMod : parent.lastMod,
    })
  }

  return categories
    .map((c) => ({ slug: c.slug, stats: statsByCategory.get(c.id) }))
    .filter((c): c is { slug: string; stats: { count: number; lastMod: Date | null } } =>
      Boolean(c.stats && c.stats.count > 0),
    )
    .map((c) => ({
      url: absoluteUrl(`/catalogo?category=${c.slug}`),
      ...(c.stats.lastMod ? { lastModified: c.stats.lastMod } : {}),
      changeFrequency: 'daily' as const,
      priority: 0.8,
    }))
}

/**
 * Cacheado sin TTL (README §27): los bots piden el sitemap a menudo y cada
 * regeneración de la ruta consultaba la BD.
 */
export const getCategoryEntries = unstable_cache(buildCategoryEntries, ['sitemap-category-entries'], {
  revalidate: false,
  tags: [CACHE_TAGS.products, CACHE_TAGS.categories],
})

/** Una entrada por producto activo, con o sin stock. */
async function buildProductEntries(): Promise<SitemapEntry[]> {
  const products = await prisma.product.findMany({
    where: { isActive: true, deletedAt: null },
    select: { slug: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
  })

  return products.map((p) => ({
    url: absoluteUrl(`/producto/${p.slug}`),
    lastModified: p.updatedAt,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }))
}

/** Cacheado sin TTL, igual que las categorías (README §27). */
export const getProductEntries = unstable_cache(buildProductEntries, ['sitemap-product-entries'], {
  revalidate: false,
  tags: [CACHE_TAGS.products],
})

// ── Serialización ────────────────────────────────────────────────────────────

/** `&`, `<` y `"` rompen el XML: las URLs de categoría llevan query string. */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const toW3C = (date: Date | string) => new Date(date).toISOString()

/**
 * Kits (o combos, README §35.3) visibles (docs/seo/plan-kits.md). Un kit sin disponibilidad no entra —
 * misma regla que los hubs de modelo: lo que no se publica, no se anuncia.
 */
export async function getKitEntries(kind: KitKind = 'KIT'): Promise<SitemapEntry[]> {
  const kits = await getCachedAllVisibleKits(kind)
  return kits.map((k) => ({
    url: absoluteUrl(kitPath(kind, k.slug)),
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }))
}

/**
 * Guías de mantenimiento publicadas y páginas de autor (docs/seo/, Fase 5).
 * Misma regla que kits y hubs: solo entra lo que se puede publicar. `lastmod` es
 * la fecha de revisión que registró el administrador, un dato real.
 */
export async function getGuideEntries(): Promise<SitemapEntry[]> {
  const { guides, articles, reviewers } = await getCachedPublishedGuideEntries()
  const priceIndex = await getCachedPublishedPriceIndex().catch(() => null)
  const hasContent = guides.length + articles.length > 0 || priceIndex !== null
  return [
    ...(priceIndex
      ? [{ url: absoluteUrl(PRICE_INDEX_PATH), lastModified: new Date(priceIndex.publishedAt), changeFrequency: 'monthly' as const, priority: 0.8 }]
      : []),
    // El índice /guias solo existe en el sitemap si tiene algo que listar.
    ...(hasContent ? [{ url: absoluteUrl('/guias'), changeFrequency: 'weekly' as const, priority: 0.6 }] : []),
    ...articles.map((a) => ({
      url: absoluteUrl(`/guias/${a.slug}`),
      lastModified: new Date(a.updatedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    ...guides.map((g) => ({
      url: absoluteUrl(`/guias/mantenimiento/${g.brandSlug}/${g.modelSlug}`),
      lastModified: g.reviewedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    ...reviewers.map((r) => ({
      url: absoluteUrl(`/autores/${r.slug}`),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
  ]
}

export function buildUrlSet(entries: SitemapEntry[]): string {
  const urls = entries
    .map((e) => {
      const parts = [`    <loc>${escapeXml(e.url)}</loc>`]
      if (e.lastModified) parts.push(`    <lastmod>${toW3C(e.lastModified)}</lastmod>`)
      if (e.changeFrequency) parts.push(`    <changefreq>${e.changeFrequency}</changefreq>`)
      if (e.priority !== undefined) parts.push(`    <priority>${e.priority.toFixed(1)}</priority>`)
      return `  <url>\n${parts.join('\n')}\n  </url>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

export function buildSitemapIndex(sitemaps: { url: string; lastModified?: Date | string }[]): string {
  const body = sitemaps
    .map((s) => {
      const parts = [`    <loc>${escapeXml(s.url)}</loc>`]
      if (s.lastModified) parts.push(`    <lastmod>${toW3C(s.lastModified)}</lastmod>`)
      return `  <sitemap>\n${parts.join('\n')}\n  </sitemap>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`
}

/** Cabeceras comunes: XML + caché de 1 h en el CDN con revalidación en segundo plano. */
export const SITEMAP_HEADERS = {
  'Content-Type': 'application/xml; charset=utf-8',
  'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
} as const

/**
 * Hubs de modelo y sus páginas de modelo × categoría (docs/seo/, Fase 2).
 *
 * Solo entran los modelos que tienen al menos un producto vendible con
 * compatibilidad **verificada**, y dentro de cada uno, solo las categorías con
 * productos. Es la misma regla que aplica el 404 de esas rutas: lo que no se
 * publica, no se anuncia.
 *
 * Mientras no haya compatibilidades cargadas, este sitemap sale vacío. Es lo
 * correcto: no hay nada publicable que ofrecer a los buscadores.
 */
export async function getModelEntries(): Promise<SitemapEntry[]> {
  const models = await getCachedPublishableModels()
  const entries: SitemapEntry[] = []

  // Índice de modelos (enlazado interno, Fase 5 ítem 8). Solo si hay algo que listar.
  if (models.length) entries.push({ url: absoluteUrl('/repuestos'), changeFrequency: 'weekly', priority: 0.7 })

  for (const model of models) {
    const path = `/repuestos/${model.brand.slug}/${model.slug}`
    entries.push({
      url: absoluteUrl(path),
      changeFrequency: 'weekly',
      priority: 0.8,
    })

    const hub = await getCachedModelHub(model.brand.slug, model.slug)
    if (!hub.ok) continue

    for (const category of hub.value.categories) {
      if (category.productCount === 0) continue
      entries.push({
        url: absoluteUrl(`${path}/${category.categorySlug}`),
        changeFrequency: 'weekly',
        priority: 0.7,
      })
    }
  }

  return entries
}
