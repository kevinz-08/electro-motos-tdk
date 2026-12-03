import { Fragment } from 'react'
import { getCachedCroSettings } from '@/lib/cache'
import { formatCOP } from '@/components/store/PriceTag'

const buildBadges = (freeShippingThreshold: number) => [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
      </svg>
    ),
    label: freeShippingThreshold > 0 ? `Envío gratis desde ${formatCOP(freeShippingThreshold)}` : 'Envíos a toda Colombia',
    short: freeShippingThreshold > 0 ? `Gratis desde ${formatCOP(freeShippingThreshold)}` : 'Envíos a Colombia',
    sub: 'A toda Colombia',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
      </svg>
    ),
    label: 'Cambio fácil',
    short: 'Cambio fácil',
    sub: 'Garantía de hasta 6 meses',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    ),
    label: 'Compra protegida',
    short: 'Compra protegida',
    sub: 'Por Wompi y Addi',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
      </svg>
    ),
    label: 'Atención personalizada',
    short: 'Te asesoramos',
    sub: 'Escríbenos',
  },
]

export async function TrustBadges() {
  const { freeShippingThreshold } = await getCachedCroSettings()
  const BADGES = buildBadges(freeShippingThreshold)
  return (
    <section id="trust-badges" className="border-y border-white/10 bg-black">
      <div className="max-w-6xl mx-auto px-2 py-3 md:px-4 md:py-5">
        <div className="grid grid-cols-4 gap-x-1 md:gap-x-6">
          {BADGES.map((badge) => (
            <Fragment key={badge.label}>
              <div className="flex flex-col items-center gap-1 text-center md:flex-row md:gap-3 md:text-left">
                <span className="shrink-0 w-6 h-6 md:w-10 md:h-10 rounded-full md:bg-white/5 flex items-center justify-center text-sky-400">
                  {badge.icon}
                </span>
                <div>
                  {/* Móvil: una sola fila de 4 con texto corto y sin línea secundaria (README §33). */}
                  <p className="text-[11px] font-semibold text-white leading-tight md:hidden">
                    {badge.short}
                  </p>
                  <p className="hidden font-semibold text-sm text-white leading-tight md:block">
                    {badge.label}
                  </p>
                  <p className="hidden text-[11px] text-white/50 mt-0.5 md:block">
                    {badge.sub}
                  </p>
                </div>
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  )
}
