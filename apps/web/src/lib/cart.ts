'use client'

/**
 * Store de carrito de compras — separado por usuario.
 *
 * PROBLEMA QUE RESUELVE:
 *   Si se usa una clave fija en localStorage (ej: 'electro-motos-cart'),
 *   todos los usuarios del mismo navegador comparten el carrito.
 *   El admin veía el carrito del cliente y viceversa.
 *
 * SOLUCIÓN:
 *   La clave de localStorage incluye el ID del usuario:
 *     Usuario autenticado: 'electro-motos-cart-{userId}'
 *     Usuario no autenticado (invitado): 'electro-motos-cart-guest'
 *
 *   Cada usuario tiene su propio carrito completamente separado.
 *   Al iniciar sesión, <GuestCartMerger /> mueve los ítems del carrito de invitado
 *   al carrito del usuario (sumando cantidades, con tope de stock) y vacía el de invitado —
 *   así no se pierde lo que se agregó antes de loguearse (guest checkout, README §22.4).
 *
 * IMPLEMENTACIÓN:
 *   - `createCartStore(key)` crea una instancia de Zustand con persist para esa clave.
 *   - `stores` es un caché módulo-nivel que evita crear múltiples instancias
 *     para el mismo usuario en el mismo ciclo de vida de la página.
 *   - `useCart()` usa `useSession()` para obtener el userId actual y retorna
 *     la instancia correcta del store.
 *
 * FLUJO:
 *   useCart() → useSession() → userId → clave localStorage → store de Zustand
 *
 * NOTA sobre useSession():
 *   Requiere que <AuthSessionProvider> (next-auth/react SessionProvider) envuelva
 *   la aplicación — está configurado en src/app/layout.tsx.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useSession } from 'next-auth/react'
import { computeBundleDiscount, type AppliedBundle, type KitKind, type Product } from '@h2r/domain'
import type { CityOption } from '@/components/checkout/CitySelector'

/** Representa un ítem dentro del carrito con su producto y cantidad */
export interface CartItem {
  product: Product
  quantity: number
}

/**
 * Kit o combo agregado con "Agregar al carrito" (README §35.3). Los productos van como
 * líneas normales en `items`; esto solo recuerda el kit para mostrar y cobrar su descuento.
 * El servidor recalcula el descuento con la BD: aquí se usa para mostrarlo.
 */
export interface CartBundle {
  kitId: string
  name: string
  slug: string
  kind: KitKind
  /** Descuento por unidad de kit, en centavos COP (el vigente al agregarlo). */
  discountCents: number
  items: Array<{ productId: string; quantity: number }>
  /** Cuántas veces se agregó. */
  quantity: number
}

/** Interfaz del store — estado + acciones */
interface CartStore {
  /** Lista de ítems actualmente en el carrito */
  items: CartItem[]

  /**
   * Agrega un producto al carrito.
   * Si el producto ya existe, incrementa la cantidad sin superar el stock disponible.
   * @param product - El producto a agregar
   * @param quantity - Cantidad a agregar (por defecto 1)
   */
  addItem: (product: Product, quantity?: number) => void

  /**
   * Elimina un producto del carrito por su ID.
   * @param productId - ID del producto a eliminar
   */
  removeItem: (productId: string) => void

  /**
   * Actualiza la cantidad de un producto en el carrito.
   * Si la cantidad es <= 0, elimina el ítem completamente.
   * @param productId - ID del producto
   * @param quantity - Nueva cantidad deseada
   */
  updateQuantity: (productId: string, quantity: number) => void

  /** Vacía el carrito completamente */
  clearCart: () => void

  /** Kits/combos agregados (ver CartBundle). */
  bundles: CartBundle[]

  /** Agrega todos los productos de un kit/combo y lo recuerda para su descuento. */
  addBundle: (bundle: Omit<CartBundle, 'quantity'>, products: Array<{ product: Product; quantity: number }>) => void

  /** Kits/combos completos en el carrito con su descuento (mismo cálculo que el servidor). */
  appliedBundles: () => AppliedBundle[]

  /** Descuento de kits/combos completos, en centavos COP. */
  bundleDiscount: () => number

  /** Subtotal del carrito (precio × cantidad, sin descuentos) en centavos COP */
  total: () => number

  /** Retorna el número total de unidades en el carrito (suma de todas las cantidades) */
  count: () => number

  /**
   * Ciudad de envío elegida en /carrito al cotizar el envío. Se persiste para
   * que /checkout la tenga preseleccionada — el cliente no la vuelve a tipear.
   */
  selectedCity: CityOption | null

  /** Actualiza la ciudad de envío seleccionada (o la limpia con null). */
  setSelectedCity: (city: CityOption | null) => void
}

/** Descuento de los kits/combos del carrito con la función del dominio (la misma que cobra el servidor). */
function discountFor(items: CartItem[], bundles: CartBundle[]) {
  return computeBundleDiscount(
    items.map((i) => ({ productId: i.product.id, quantity: i.quantity, price: i.product.price })),
    bundles.map((b) => ({ kitId: b.kitId, quantity: b.quantity })),
    bundles.map((b) => ({
      id: b.kitId, name: b.name, kind: b.kind, discountCents: b.discountCents, isActive: true, items: b.items,
    })),
  )
}

/**
 * Caché de instancias de stores por clave de localStorage.
 * Evita crear múltiples instancias de Zustand para el mismo usuario
 * cuando useCart() es llamado desde distintos componentes.
 *
 * La clave es el identificador del store (ej: 'electro-motos-cart-abc123').
 */
const stores: Record<string, ReturnType<typeof createCartStore>> = {}

/**
 * Crea una nueva instancia del store de carrito para una clave de almacenamiento dada.
 * Solo se llama una vez por clave gracias al caché `stores`.
 *
 * @param storageKey - Clave de localStorage. Ej: 'electro-motos-cart-userId123'
 */
function createCartStore(storageKey: string) {
  return create<CartStore>()(
    persist(
      (set, get) => {
        /**
         * Tras quitar o reducir productos, cada kit queda con las unidades que todavía están
         * completas: si el cliente rompe el combo, el descuento desaparece y no vuelve solo.
         */
        const pruneBundles = () => {
          const { items, bundles } = get()
          if (bundles.length === 0) return
          const applied = discountFor(items, bundles).applied
          const kept = bundles.flatMap((b) => {
            const q = applied.find((a) => a.kitId === b.kitId)?.quantity ?? 0
            return q > 0 ? [{ ...b, quantity: q }] : []
          })
          set({ bundles: kept })
        }

        return {
        items: [],
        bundles: [],

        addItem: (product, quantity = 1) => {
          set((state) => {
            const existing = state.items.find((i) => i.product.id === product.id)
            if (existing) {
              // Incrementar cantidad sin superar el stock disponible
              return {
                items: state.items.map((i) =>
                  i.product.id === product.id
                    ? { ...i, quantity: Math.min(i.quantity + quantity, product.stock) }
                    : i,
                ),
              }
            }
            // Producto nuevo: agregar al final del carrito
            return { items: [...state.items, { product, quantity }] }
          })
        },

        removeItem: (productId) => {
          set((state) => ({
            items: state.items.filter((i) => i.product.id !== productId),
          }))
          pruneBundles()
        },

        updateQuantity: (productId, quantity) => {
          if (quantity <= 0) {
            // Cantidad 0 o negativa = eliminar el ítem
            get().removeItem(productId)
            return
          }
          set((state) => ({
            items: state.items.map((i) =>
              i.product.id === productId ? { ...i, quantity } : i,
            ),
          }))
          pruneBundles()
        },

        clearCart: () => set({ items: [], bundles: [] }),

        addBundle: (bundle, products) => {
          for (const { product, quantity } of products) get().addItem(product, quantity)
          set((state) => {
            const existing = state.bundles.find((b) => b.kitId === bundle.kitId)
            return {
              bundles: existing
                ? state.bundles.map((b) => (b.kitId === bundle.kitId ? { ...bundle, quantity: b.quantity + 1 } : b))
                : [...state.bundles, { ...bundle, quantity: 1 }],
            }
          })
        },

        appliedBundles: () => discountFor(get().items, get().bundles).applied,

        bundleDiscount: () => discountFor(get().items, get().bundles).discountTotal,

        // Total = suma de (precio unitario × cantidad) para cada ítem, en centavos COP
        total: () => get().items.reduce((acc, i) => acc + i.product.price * i.quantity, 0),

        // Count = suma de unidades (no de líneas distintas)
        count: () => get().items.reduce((acc, i) => acc + i.quantity, 0),

        selectedCity: null,
        setSelectedCity: (city) => set({ selectedCity: city }),
        }
      },
      {
        name: storageKey, // Clave única en localStorage para este usuario
      },
    ),
  )
}

/**
 * Hook principal del carrito de compras.
 *
 * Retorna el store de Zustand correspondiente al usuario actualmente autenticado.
 * Si no hay sesión, usa el carrito de invitado ('guest').
 *
 * Uso:
 * ```tsx
 * const { items, addItem, removeItem, total, count, clearCart } = useCart()
 * ```
 *
 * El carrito se persiste automáticamente en localStorage con una clave
 * específica por usuario, por lo que sobrevive recargas de página y cada
 * usuario ve únicamente sus propios ítems.
 */
export function useCart() {
  const { data: session } = useSession()

  // Si hay sesión activa, usar el ID del usuario; si no, usar 'guest'
  const userId = (session?.user as { id?: string } | undefined)?.id ?? 'guest'
  const storageKey = `electro-motos-cart-${userId}`

  // Crear el store si no existe para este usuario, o recuperar el existente del caché
  if (!stores[storageKey]) {
    // eslint-disable-next-line react-hooks/immutability
    stores[storageKey] = createCartStore(storageKey)
  }

  // Llamar al hook de Zustand y retornar el estado + acciones
  return stores[storageKey]()
}

/**
 * Fusiona el carrito de invitado en el carrito del usuario recién autenticado.
 * Idempotente: tras fusionar, el carrito de invitado queda vacío.
 */
export function mergeGuestCartInto(userId: string): void {
  const guestKey = 'electro-motos-cart-guest'
  const userKey = `electro-motos-cart-${userId}`
  if (!stores[guestKey]) stores[guestKey] = createCartStore(guestKey)
  if (!stores[userKey]) stores[userKey] = createCartStore(userKey)

  const guest = stores[guestKey].getState()
  if (guest.items.length === 0) return

  const user = stores[userKey].getState()
  for (const { product, quantity } of guest.items) {
    user.addItem(product, quantity)
  }
  // Los kits del carrito de invitado se suman a los del usuario (las unidades ya se movieron arriba).
  if (guest.bundles.length > 0) {
    const merged = [...user.bundles]
    for (const b of guest.bundles) {
      const i = merged.findIndex((m) => m.kitId === b.kitId)
      if (i >= 0) merged[i] = { ...merged[i]!, quantity: merged[i]!.quantity + b.quantity }
      else merged.push(b)
    }
    stores[userKey].setState({ bundles: merged })
  }
  if (!user.selectedCity && guest.selectedCity) user.setSelectedCity(guest.selectedCity)
  guest.clearCart()
}
