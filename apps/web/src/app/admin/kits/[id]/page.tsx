/** `/admin/kits/[id]` — crear (`id === 'nuevo'`) o editar un kit. Ver KitEditPage. */
import { KitEditPage } from '@/components/admin/kits/KitEditPage'

export default async function EditKitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <KitEditPage id={id} kind="KIT" />
}
