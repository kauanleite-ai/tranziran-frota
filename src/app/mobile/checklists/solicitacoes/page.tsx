import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileShell } from '@/components/system/mobile/MobileShell'
import { FilaOS } from '@/components/operacional/FilaOS'
import { carregarOrdensComProblema } from '@/lib/actions/setores-operacionais'
import { exigirSolicitanteOS } from '@/lib/auth/sessao-operacional'

export default async function SolicitacoesMobile() {
  await exigirSolicitanteOS()
  const ordens = await carregarOrdensComProblema(null, true)
  return (
    <MobileShell>
      <MobileHeader title="OS solicitadas" backHref="/mobile/checklists" />
      <div className="p-4"><FilaOS ordens={ordens} rotaDetalhe="/mobile/checklists/solicitacoes" solicitacoes /></div>
    </MobileShell>
  )
}
