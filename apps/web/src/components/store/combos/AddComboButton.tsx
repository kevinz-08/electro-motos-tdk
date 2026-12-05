'use client'

/** Botón "Agregar combo al carrito" (README §35.3). El descuento se cobra en el carrito. */
import { ShoppingCart } from 'lucide-react'
import { useAddKitToCart } from '@/lib/use-add-kit-to-cart'
import type { KitSummary } from '@/lib/kits'

export function AddComboButton({
  combo, size = 'md', className = '',
}: { combo: KitSummary; size?: 'md' | 'lg'; className?: string }) {
  const addKit = useAddKitToCart()
  const sizing = size === 'lg' ? 'px-6 py-4 text-base' : 'px-4 py-2.5 text-sm'
  return (
    <button
      type="button"
      onClick={() => addKit(combo)}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-sky-400 font-bold text-black hover:bg-sky-500 hover:text-white active:scale-95 transition-all ${sizing} ${className}`}
    >
      <ShoppingCart className={size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} aria-hidden="true" />
      Agregar combo
    </button>
  )
}
