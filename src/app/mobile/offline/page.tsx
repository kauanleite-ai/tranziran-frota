import { MobileHeader } from '@/components/mobile/MobileHeader'
import { OfflinePreparationClient } from '@/components/offline/OfflinePreparationClient'
import { listarVeiculos } from '@/lib/actions/veiculos'

export default async function MobileOfflinePreparationPage() {
  const vehicles = await listarVeiculos({ status: 'ativo' })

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
