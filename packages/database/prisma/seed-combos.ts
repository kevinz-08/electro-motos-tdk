/**
 * Crea 2 combos de ejemplo (README §35.3) con productos que YA existen en el catálogo.
 *
 *   pnpm --filter @h2r/database seed:combos            → dry-run: muestra qué armaría, no escribe
 *   pnpm --filter @h2r/database seed:combos -- --apply → crea/actualiza los combos
 *
 * - Un combo junta productos de DISTINTAS partes (categorías) de UNA misma moto.
 * - Idempotente: upsert por `slug` (kind = COMBO); correrlo dos veces no duplica nada.
 * - Cada producto se busca por su nombre exacto; debe estar activo, sin borrar y con stock.
 *   Si falta alguno, el combo se omite (no se arma un combo incompleto).
 * - El descuento es el % indicado sobre la suma, redondeado a miles de pesos y menor que la suma.
 * - No sube imágenes: la tienda muestra el mosaico con las fotos de los productos.
 * - Precios en centavos COP (enteros).
 */
import 'dotenv/config'
import { PrismaClient } from '../src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg({ connectionString: process.env['DATABASE_URL'] ?? '' })
const prisma = new PrismaClient({ adapter })

interface ComboTemplate {
  slug: string
  name: string
  description: string
  /** Slug del MotorcycleModel. */
  modelSlug: string
  discountPercent: number
  /** Nombres exactos de los productos (uno por parte de la moto). */
  products: string[]
}

const TEMPLATES: ComboTemplate[] = [
  {
    slug: 'combo-electrico-llantas-fz-2-0',
    name: 'Combo eléctrico, luces y llanta FZ 2.0',
    description: 'Bobina de alta, bombillo LED H4, llanta trasera 140/70-17 y espejo Stealth para renovar tu Yamaha FZ 2.0 por partes.',
    modelSlug: 'fz-2-0',
    discountPercent: 8,
    products: [
      'BOBINA DE ALTA FZ 2.0-BWS FI',
      'BOMBILLO H4 LED 10000 LUMENS TELL UNIDAD',
      'LLANTA 140/70-17 TL SKY 030',
      'ESPEJO STEALTH MAX CARBONO',
    ],
  },
  {
    slug: 'combo-gixxer-150-filtro-fender-llanta',
    name: 'Combo Gixxer 150: filtro, fender, espejo y llanta',
    description: 'Filtro de aire de alto flujo, fender, espejo Stealth y llanta delantera 100/80-17 para tu Suzuki Gixxer 150.',
    modelSlug: 'gixxer-150',
    discountPercent: 8,
    products: [
      'FILTRO AIRE ALTO FLUJO GIXXER 150 Y 250 FI',
      'FENDER PARA GIXXER 150- 250 FI',
      'ESPEJO STEALTH MAX NEGRO CARENAJE',
      'LLANTA 100/80-17 TL SKY 030',
    ],
  },
]

const apply = process.argv.includes('--apply')
const pesos = (cents: number) => `$${(cents / 100).toLocaleString('es-CO')}`

async function main() {
  console.log(apply ? '== APLICANDO combos ==' : '== DRY-RUN (usa --apply para escribir) ==')

  for (const t of TEMPLATES) {
    const model = await prisma.motorcycleModel.findFirst({ where: { slug: t.modelSlug }, select: { id: true, name: true } })
    if (!model) {
      console.log(`\n✗ ${t.slug}: no existe la moto "${t.modelSlug}" — se omite`)
      continue
    }

    const found = await prisma.product.findMany({
      where: { name: { in: t.products }, isActive: true, deletedAt: null, stock: { gt: 0 } },
      select: { id: true, name: true, price: true, stock: true, category: { select: { name: true } } },
    })
    const missing = t.products.filter((n) => !found.some((p) => p.name === n))
    if (missing.length > 0) {
      console.log(`\n✗ ${t.slug}: faltan productos en stock (${missing.join(', ')}) — se omite`)
      continue
    }
    // Mismo orden que la plantilla; si hay nombres repetidos, el de más stock.
    const items = t.products.map((n) => found.filter((p) => p.name === n).sort((a, b) => b.stock - a.stock)[0]!)

    const total = items.reduce((s, p) => s + p.price, 0)
    let discountCents = Math.round((total * t.discountPercent) / 100 / 100_000) * 100_000
    if (discountCents >= total) discountCents = 0

    console.log(`\n✓ ${t.name} (${model.name})`)
    for (const p of items) console.log(`   - [${p.category.name}] ${p.name} ${pesos(p.price)} (stock ${p.stock})`)
    console.log(`   suma ${pesos(total)} − descuento ${pesos(discountCents)} = ${pesos(total - discountCents)}`)

    if (!apply) continue

    const data = {
      name: t.name,
      description: t.description,
      discountCents,
      modelId: model.id,
      kind: 'COMBO' as const,
      isActive: true,
      deletedAt: null,
    }
    await prisma.$transaction(async (tx) => {
      const combo = await tx.kit.upsert({ where: { slug: t.slug }, create: { slug: t.slug, ...data }, update: data })
      await tx.kitItem.deleteMany({ where: { kitId: combo.id } })
      await tx.kitItem.createMany({
        data: items.map((p, order) => ({ kitId: combo.id, productId: p.id, quantity: 1, order })),
      })
    })
    console.log('   → guardado')
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
