import { MobileHeader } from '@/components/mobile/MobileHeader'
import { OfflinePreparationClient } from '@/components/offline/OfflinePreparationClient'
import { listarVeiculosChecklistAutorizados } from '@/lib/actions/checklist-profile-access'

export default async function MobileOfflinePreparationPage() {
  const vehicles = await listarVeiculosChecklistAutorizados()

  return (
    <div className="min-h-[100dvh] bg-surface-muted">
      <MobileHeader
        title="Operação offline"
        subtitle="Instalação, cache e snapshot controlado"
        backHref="/mobile/checklists"
      />
      <OfflinePreparationClient vehicles={vehicles as never} />
    </div>
  )
}
