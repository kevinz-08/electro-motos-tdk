/**
 * Búsqueda de modelos de moto para el editor de compatibilidades del admin.
 *
 * Funciones puras (sin React ni red) para que el combobox de
 * `ProductFitmentsEditor` se pueda probar aparte:
 *   - `filterModels`: filtra por marca + modelo, sin tildes ni mayúsculas.
 *   - `splitBrandModel`: separa "Honda CB 190" en marca conocida + modelo.
 *   - `findExistingModel`: evita crear un duplicado de un modelo que ya existe.
 *
 * El alta real de un modelo nuevo la hace `POST /admin/fitments/models`, que usa un
 * upsert por (marca, slug): si el modelo existiera, ese upsert pisaría su cilindraje
 * y años con null. Por eso el editor consulta `findExistingModel` antes de crear.
 */

/**
 * Mismo criterio que `toMotorcycleSlug` del dominio (la API calcula el slug con
 * esa función). Se repite aquí para que este módulo no arrastre todo `@h2r/domain`.
 */
function toMotorcycleSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export interface SearchableModel {
  id: string
  name: string
  slug: string
  aliases?: string[]
  brand: { name: string; slug: string }
}

/** Minúsculas, sin tildes y con espacios colapsados. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Modelos cuyo "marca modelo" (o alias) contiene todas las palabras de la búsqueda. */
export function filterModels<T extends SearchableModel>(models: T[], query: string, limit = 8): T[] {
  const words = normalizeText(query).split(' ').filter(Boolean)
  if (words.length === 0) return models.slice(0, limit)
  return models
    .filter((m) => {
      const haystack = normalizeText(`${m.brand.name} ${m.name} ${(m.aliases ?? []).join(' ')}`)
      return words.every((w) => haystack.includes(w))
    })
    .slice(0, limit)
}

/**
 * Separa lo que escribió el admin en marca y modelo. Si empieza por una marca ya
 * registrada, esa es la marca y el resto el modelo; si no, la primera palabra se
 * toma como marca (el admin puede corregirla antes de guardar).
 */
export function splitBrandModel(query: string, brandNames: string[]): { brand: string; model: string } {
  const clean = query.trim().replace(/\s+/g, ' ')
  if (!clean) return { brand: '', model: '' }
  const normalized = normalizeText(clean)
  // La marca más larga primero: "Royal Enfield" antes que "Royal".
  const known = [...brandNames].sort((a, b) => b.length - a.length)
  for (const brand of known) {
    const nb = normalizeText(brand)
    if (normalized === nb) return { brand, model: '' }
    if (normalized.startsWith(nb + ' ')) {
      return { brand, model: clean.slice(brand.length).trim() }
    }
  }
  const [first, ...rest] = clean.split(' ')
  return { brand: rest.length > 0 ? first : '', model: rest.length > 0 ? rest.join(' ') : first }
}

/** El modelo que ya existe con esa marca y nombre (mismo slug), o undefined. */
export function findExistingModel<T extends SearchableModel>(models: T[], brand: string, name: string): T | undefined {
  const brandSlug = toMotorcycleSlug(brand)
  const modelSlug = toMotorcycleSlug(name)
  if (!brandSlug || !modelSlug) return undefined
  return models.find((m) => m.brand.slug === brandSlug && m.slug === modelSlug)
}

/** True si ya hay un modelo cuyo "marca modelo" coincide exactamente con el texto. */
export function hasExactMatch(models: SearchableModel[], query: string): boolean {
  const q = normalizeText(query)
  return !!q && models.some((m) => normalizeText(`${m.brand.name} ${m.name}`) === q)
}
