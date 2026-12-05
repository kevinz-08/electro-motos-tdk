'use client'

/**
 * Agrega un kit o combo al carrito (README §35.3): sus productos como líneas normales y
 * el kit en `bundles`, para que el carrito muestre el descuento y el checkout lo envíe.
 * El servidor recalcula el descuento con la BD al crear el pedido.
 */
import { toast } from 'sonner'
import { kitKindLabel, type Product } from '@h2r/domain'
import { useCart } from '@/lib/cart'
import { toPesos, track } from '@/lib/analytics'
import type { KitSummary } from '@/lib/kits'

/** El carrito guarda el producto completo; una fila de kit trae solo lo necesario. */
function toCartProduct(item: KitSummary['items'][number]): Product {
  return {
    id: item.productId,
    name: item.name,
    slug: item.slug,
    description: '',
    price: item.price,
    compareAtPrice: null,
    stock: item.stock,
    sku: item.sku,
    images: item.image ? [item.image] : [],
    isActive: true,
    weightKg: null,
    heightCm: null,
    widthCm: null,
    lengthCm: null,
    categoryId: '',
    createdAt: new Date(0),
    updatedAt: new Date(0),
  }
}

export function useAddKitToCart() {
  const { addBundle } = useCart()

  return (kit: KitSummary) => {
    addBundle(
      {
        kitId: kit.id,
        name: kit.name,
        slug: kit.slug,
        kind: kit.kind,
        discountCents: kit.discountCents,
        items: kit.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      },
      kit.items.map((i) => ({ product: toCartProduct(i), quantity: i.quantity })),
    )
    const label = kitKindLabel(kit.kind)
    track('add_to_cart', {
      currency: 'COP',
      value: toPesos(kit.price),
      items: kit.items.map((i) => ({
        item_id: i.sku, item_name: i.name, price: toPesos(i.price), quantity: i.quantity, item_list_name: label,
      })),
    })
    toast.success(`${label === 'combo' ? 'Combo' : 'Kit'} agregado al carrito`, {
      description: kit.discountCents > 0 ? `${kit.name} · el descuento se aplica en el carrito` : kit.name,
    })
  }
}
