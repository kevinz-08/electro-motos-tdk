/** `/admin/combos/[id]` — crear (`id === 'nuevo'`) o editar un combo. Ver KitEditPage. */
import { KitEditPage } from '@/components/admin/kits/KitEditPage'

export default async function EditComboPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <KitEditPage id={id} kind="COMBO" />
}
