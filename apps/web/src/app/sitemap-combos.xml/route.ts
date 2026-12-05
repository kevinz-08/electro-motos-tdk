/**
 * Sitemap de combos — solo combos visibles (activos, con disponibilidad). README §35.3.
 */
import { buildUrlSet, getKitEntries, SITEMAP_HEADERS } from '@/lib/sitemap'

// Red de seguridad: los datos se invalidan por tag (lib/cache.ts, README §27).
export const revalidate = 86400

export async function GET() {
  // Sin la columna `kind` (migración aún no aplicada), un sitemap vacío en vez de un 500.
  let entries: Awaited<ReturnType<typeof getKitEntries>> = []
  try {
    entries = await getKitEntries('COMBO')
  } catch (e) {
    console.error('[combos] no se pudo generar sitemap-combos.xml', e)
  }
  return new Response(buildUrlSet(entries), { headers: SITEMAP_HEADERS })
}
