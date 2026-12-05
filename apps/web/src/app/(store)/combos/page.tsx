/**
 * `/combos` — índice de combos (README §35.3).
 *
 * Un combo junta productos para distintas partes de una misma moto. Misma lógica que los
 * kits (tabla Kit con kind = COMBO); cambia el diseño: los combos se agrupan por moto y
 * cada tarjeta destaca las partes que cubre y el ahorro.
 */
import type { Metadata } from 'next'
import { BadgePercent, Bike, PackageCheck } from 'lucide-react'
import { Breadcrumbs } from '@/components/store/Breadcrumbs'
import { JsonLd } from '@/components/seo/JsonLd'
import { ComboCard } from '@/components/store/combos/ComboCard'
import { kitItemListJsonLd } from '@/lib/structured-data'
import { canonical } from '@/lib/seo'
import { getCachedAllVisibleKits } from '@/lib/cache'
import type { KitSummary } from '@/lib/kits'

// Red de seguridad: los datos se invalidan por tag (lib/cache.ts, README §27).
export const revalidate = 86400

export const metadata: Metadata = {
  title: 'Combos para Motos: repuestos por partes con descuento',
  description: 'Combos de repuestos para distintas partes de tu moto (frenos, transmisión, eléctrico y más) con descuento por llevar el combo completo. Envío a toda Colombia.',
  alternates: canonical('/combos'),
  robots: { index: true, follow: true },
}

const STEPS = [
  { Icon: Bike, title: 'Elige tu moto', text: 'Cada combo está armado para un modelo.' },
  { Icon: PackageCheck, title: 'Llévalo completo', text: 'Varias partes de la moto en un solo pedido.' },
  { Icon: BadgePercent, title: 'Ahorra al pagar', text: 'El descuento se aplica en el carrito.' },
]

/** Agrupa por moto; los combos sin moto van al final como "Combos generales". */
function groupByModel(combos: KitSummary[]): Array<{ label: string; combos: KitSummary[] }> {
  const groups = new Map<string, KitSummary[]>()
  for (const c of combos) {
    const key = c.modelLabel ?? ''
    groups.set(key, [...(groups.get(key) ?? []), c])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'es')))
    .map(([label, list]) => ({ label: label ? `Para ${label}` : 'Combos generales', combos: list }))
}

export default async function CombosIndexPage() {
  // Si la lectura falla (p. ej. migración sin aplicar), la página se sirve vacía en vez de caerse.
  let combos: KitSummary[] = []
  try {
    combos = await getCachedAllVisibleKits('COMBO')
  } catch (e) {
    console.error('[combos] no se pudo leer el índice de combos', e)
  }
  const groups = groupByModel(combos)

  return (
    <div className="bg-white min-h-screen">
      {combos.length > 0 && <JsonLd data={kitItemListJsonLd(combos, 'Combos para motos')} />}

      {/* ── Encabezado ── */}
      <section className="bg-black text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 md:pb-14">
          <div className="[&_nav_a]:text-white/50 [&_nav_span]:text-white/70">
            <Breadcrumbs items={[{ label: 'Inicio', href: '/' }, { label: 'Combos' }]} />
          </div>
          <p className="mt-8 text-xs font-bold uppercase tracking-[0.2em] text-sky-400">Combos H2R</p>
          <h1 className="mt-2 text-3xl sm:text-5xl font-black tracking-tight max-w-3xl">
            Tu moto completa, <span className="text-sky-400">por partes</span> y con descuento
          </h1>
          <p className="mt-4 max-w-2xl text-white/60 leading-relaxed">
            Repuestos para distintas partes de una misma moto, armados en un solo combo. Llévalo completo y ahorra.
          </p>
          <ol className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {STEPS.map(({ Icon, title, text }, i) => (
              <li key={title} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-400 text-black">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-bold">{i + 1}. {title}</span>
                  <span className="block text-xs text-white/50 mt-0.5">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Combos por moto ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-14">
        {combos.length === 0 ? (
          <p className="text-gray-500">Todavía no hay combos publicados. Vuelve pronto.</p>
        ) : (
          groups.map((g) => (
            <section key={g.label} aria-labelledby={`combos-${g.label}`}>
              <div className="mb-6 flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3">
                <h2 id={`combos-${g.label}`} className="text-xl sm:text-2xl font-bold text-gray-900">{g.label}</h2>
                <span className="shrink-0 text-sm text-gray-400">
                  {g.combos.length} {g.combos.length === 1 ? 'combo' : 'combos'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {g.combos.map((c) => <ComboCard key={c.id} combo={c} />)}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
