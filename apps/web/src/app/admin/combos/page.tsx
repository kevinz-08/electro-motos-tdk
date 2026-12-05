/** `/admin/combos` — lista de combos (README §35.3). Misma tabla y lógica que los kits. */
import { KitsAdminList } from '@/components/admin/kits/KitsAdminList'

export default function AdminCombosPage() {
  return <KitsAdminList kind="COMBO" />
}
