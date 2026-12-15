'use client'

/**
 * Selector de modelo de moto con búsqueda y alta al momento.
 *
 * Reemplaza al `<select>` del editor de compatibilidades: si la moto no está en
 * la lista, el admin la escribe y la crea desde aquí (marca + modelo), sin salir
 * del producto. Mientras no haya ningún modelo, el control no queda en blanco:
 * muestra el aviso y deja escribir directamente.
 *
 * Vive dentro del <form> del producto: todos los botones son `type="button"` y
 * Enter no envía el formulario.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Plus, X } from 'lucide-react'
import {
  filterModels,
  findExistingModel,
  hasExactMatch,
  splitBrandModel,
  type SearchableModel,
} from '@/lib/fitment-model-search'

const INPUT =
  'w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors'

interface Props<T extends SearchableModel> {
  models: T[]
  /** id del modelo elegido ('' = ninguno). */
  value: string
  onChange: (modelId: string) => void
  /** Crea el modelo en el servidor y lo devuelve; null si falló (el llamador ya avisó del error). */
  onCreate: (brandName: string, modelName: string) => Promise<T | null>
  disabled?: boolean
}

export function FitmentModelPicker<T extends SearchableModel>({ models, value, onChange, onCreate, disabled }: Props<T>) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState({ brand: '', model: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  // Cierra la lista al hacer clic fuera.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const selected = models.find((m) => m.id === value)
  const brandNames = useMemo(() => [...new Set(models.map((m) => m.brand.name))].sort(), [models])
  const results = useMemo(() => filterModels(models, query), [models, query])
  const canCreate = query.trim().length > 0 && !hasExactMatch(models, query)

  const choose = (m: T) => {
    onChange(m.id)
    setQuery('')
    setOpen(false)
    setCreating(false)
    setError(null)
  }

  const startCreate = () => {
    setDraft(splitBrandModel(query, brandNames))
    setCreating(true)
    setOpen(false)
    setError(null)
  }

  const confirmCreate = async () => {
    const brand = draft.brand.trim()
    const model = draft.model.trim()
    if (!brand || !model) return setError('Escribe la marca y el modelo')
    // El alta de la API pisaría los datos de un modelo que ya existe: si ya está, solo se selecciona.
    const existing = findExistingModel(models, brand, model)
    if (existing) return choose(existing)
    setSaving(true)
    const created = await onCreate(brand, model)
    setSaving(false)
    if (!created) return setError('No se pudo crear el modelo')
    choose(created)
  }

  const blockEnter = (e: KeyboardEvent, action?: () => void) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    action?.()
  }

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 sm:col-span-3">
        <span className="flex min-w-0 items-center gap-2 text-sm text-white">
          <Check className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="truncate">
            {selected.brand.name} {selected.name}
          </span>
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('')}
          className="shrink-0 text-xs text-white/50 underline hover:text-white disabled:opacity-40"
        >
          Cambiar
        </button>
      </div>
    )
  }

  return (
    <div ref={rootRef} className="relative sm:col-span-3">
      <input
        type="text"
        value={query}
        disabled={disabled}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setCreating(false)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => blockEnter(e, canCreate && results.length === 0 ? startCreate : undefined)}
        placeholder={models.length === 0 ? 'Escribe la moto (ej. Honda CB 190R) para crearla…' : 'Buscar o escribir el modelo de moto…'}
        className={INPUT}
        aria-label="Modelo de moto"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls="fitment-model-options"
      />

      {open && (
        <ul
          id="fitment-model-options"
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-white/10 bg-[#111] py-1 shadow-xl"
        >
          {results.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => choose(m)}
                className="w-full px-4 py-2 text-left text-sm text-white/80 hover:bg-white/10"
              >
                {m.brand.name} {m.name}
              </button>
            </li>
          ))}
          {results.length === 0 && !canCreate && (
            <li className="px-4 py-2 text-xs text-white/40">
              {models.length === 0 ? 'Aún no hay modelos: escribe la moto y créala aquí.' : 'Sin resultados.'}
            </li>
          )}
          {canCreate && (
            <li className={results.length > 0 ? 'border-t border-white/10' : ''}>
              <button
                type="button"
                onClick={startCreate}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-blue-300 hover:bg-white/10"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="truncate">Crear «{query.trim()}» como modelo nuevo</span>
              </button>
            </li>
          )}
        </ul>
      )}

      {creating && (
        <div className="mt-2 space-y-2 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-white/70">Modelo nuevo</p>
            <button
              type="button"
              onClick={() => setCreating(false)}
              aria-label="Cancelar"
              className="text-white/40 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              list="fitment-brand-options"
              value={draft.brand}
              onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
              onKeyDown={(e) => blockEnter(e)}
              placeholder="Marca"
              className={INPUT}
              aria-label="Marca de la moto"
            />
            <input
              type="text"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              onKeyDown={(e) => blockEnter(e, confirmCreate)}
              placeholder="Modelo"
              className={INPUT}
              aria-label="Nombre del modelo"
            />
          </div>
          <datalist id="fitment-brand-options">
            {brandNames.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          {error && <p className="text-xs text-red-400/80">{error}</p>}
          <p className="text-[11px] text-white/35">
            Se crea sin cilindraje ni años; los puedes completar en Compatibilidades. Si la marca no existe, también se crea.
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={confirmCreate}
            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-40"
          >
            {saving ? 'Creando…' : 'Crear y seleccionar'}
          </button>
        </div>
      )}
    </div>
  )
}
