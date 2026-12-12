import { describe, expect, it } from 'vitest'
import {
  filterModels,
  findExistingModel,
  hasExactMatch,
  normalizeText,
  splitBrandModel,
  type SearchableModel,
} from './fitment-model-search'

const models: SearchableModel[] = [
  { id: '1', name: 'CB 190R', slug: 'cb-190r', aliases: ['CB190'], brand: { name: 'Honda', slug: 'honda' } },
  { id: '2', name: 'Pulsar NS 200', slug: 'pulsar-ns-200', brand: { name: 'Bajaj', slug: 'bajaj' } },
  { id: '3', name: 'Himalayan', slug: 'himalayan', brand: { name: 'Royal Enfield', slug: 'royal-enfield' } },
  { id: '4', name: 'Crypton', slug: 'crypton', brand: { name: 'Yamaha', slug: 'yamaha' } },
]

describe('normalizeText', () => {
  it('quita tildes, mayúsculas y espacios de más', () => {
    expect(normalizeText('  Yamáha   CRYPTÓN ')).toBe('yamaha crypton')
  })
})

describe('filterModels', () => {
  it('encuentra por marca y modelo en cualquier orden', () => {
    expect(filterModels(models, 'honda cb').map((m) => m.id)).toEqual(['1'])
    expect(filterModels(models, 'ns bajaj').map((m) => m.id)).toEqual(['2'])
  })

  it('encuentra por alias', () => {
    expect(filterModels(models, 'cb190').map((m) => m.id)).toEqual(['1'])
  })

  it('ignora tildes y mayúsculas', () => {
    expect(filterModels(models, 'YAMÁHA').map((m) => m.id)).toEqual(['4'])
  })

  it('sin texto devuelve los primeros modelos (respeta el límite)', () => {
    expect(filterModels(models, '', 2)).toHaveLength(2)
  })

  it('sin coincidencias devuelve lista vacía (el editor ofrece crear el modelo)', () => {
    expect(filterModels(models, 'suzuki gixxer')).toEqual([])
  })
})

describe('splitBrandModel', () => {
  const brands = ['Honda', 'Royal Enfield', 'Royal', 'Yamaha']

  it('usa la marca registrada al inicio del texto', () => {
    expect(splitBrandModel('Honda CB 125F', brands)).toEqual({ brand: 'Honda', model: 'CB 125F' })
  })

  it('prefiere la marca más larga', () => {
    expect(splitBrandModel('royal enfield meteor 350', brands)).toEqual({ brand: 'Royal Enfield', model: 'meteor 350' })
  })

  it('con una marca nueva toma la primera palabra como marca', () => {
    expect(splitBrandModel('Suzuki Gixxer 150', brands)).toEqual({ brand: 'Suzuki', model: 'Gixxer 150' })
  })

  it('con una sola palabra desconocida la deja como modelo', () => {
    expect(splitBrandModel('Gixxer', brands)).toEqual({ brand: '', model: 'Gixxer' })
  })

  it('solo la marca deja el modelo vacío', () => {
    expect(splitBrandModel('Yamaha', brands)).toEqual({ brand: 'Yamaha', model: '' })
  })

  it('texto vacío', () => {
    expect(splitBrandModel('   ', brands)).toEqual({ brand: '', model: '' })
  })
})

describe('findExistingModel', () => {
  it('detecta el modelo existente aunque cambien mayúsculas, tildes o espacios', () => {
    expect(findExistingModel(models, 'HONDA', 'cb  190r')?.id).toBe('1')
    expect(findExistingModel(models, 'Yamáha', 'Crypton')?.id).toBe('4')
  })

  it('devuelve undefined si no existe o faltan datos', () => {
    expect(findExistingModel(models, 'Suzuki', 'Gixxer')).toBeUndefined()
    expect(findExistingModel(models, '', 'Crypton')).toBeUndefined()
  })
})

describe('hasExactMatch', () => {
  it('true solo con coincidencia exacta de "marca modelo"', () => {
    expect(hasExactMatch(models, 'honda cb 190r')).toBe(true)
    expect(hasExactMatch(models, 'honda cb')).toBe(false)
    expect(hasExactMatch(models, '')).toBe(false)
  })
})
