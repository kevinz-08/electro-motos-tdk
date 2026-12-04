/**
 * Migas de pan visibles + JSON-LD `BreadcrumbList` (docs/seo/, Fase 2).
 *
 * El marcado y lo que se ve son lo mismo: se generan del mismo array, así que
 * nunca pueden contradecirse. Google penaliza el structured data que no
 * corresponde con el contenido visible.
 *
 * El último elemento no enlaza (es la página actual) y se marca con
 * `aria-current="page"`.
 *
 * Server Component: no necesita interacción.
 */
import Link from 'next/link'
import { JsonLd } from '@/components/seo/JsonLd'
import { breadcrumbJsonLd } from '@/lib/structured-data'

export interface BreadcrumbItem {
  label: string
  /** Sin `href` = elemento actual: ni enlaza ni se puede clicar. */
  href?: string
}

interface Props {
  items: BreadcrumbItem[]
  /** Todo en un renglón: el elemento actual se corta con "…" si no cabe. */
  singleLine?: boolean
}

export function Breadcrumbs({ items, singleLine = false }: Props) {
  if (items.length === 0) return null

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(items)} />
      <nav aria-label="Ruta de navegación">
        <ol
          className={`flex items-center gap-1.5 text-xs text-gray-400 ${singleLine ? 'whitespace-nowrap' : 'flex-wrap'}`}
        >
          {items.map((item, index) => (
            <li
              key={`${item.label}-${index}`}
              className={`flex items-center gap-1.5${
                singleLine ? (item.href ? ' min-w-0' : ' min-w-16 flex-1') : ''
              }`}
            >
              {index > 0 && <span aria-hidden="true">/</span>}
              {item.href ? (
                <Link
                  href={item.href}
                  className={`hover:text-gray-600 transition-colors${singleLine ? ' truncate' : ''}`}
                >
                  {item.label}
                </Link>
              ) : (
                <span className={`text-gray-600${singleLine ? ' truncate' : ''}`} aria-current="page">
                  {item.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </>
  )
}
