import Link from 'next/link'
import { Header } from '@/components/layout/Header'
import { FilaOS } from '@/components/operacional/FilaOS'
import { carregarOrdensComProblema } from '@/lib/actions/setores-operacionais'
import { exigirSolicitanteOS } from '@/lib/auth/sessao-operacional'

export default async function SolicitacoesWeb() {
  await exigirSolicitanteOS()
  const ordens = await carregarOrdensComProblema(null, true)
  return (
    <>
      <Header title="OS solicitadas" subtitle="Acompanhamento dos seus checklists" />
      <div className="space-y-4 p-6">
        <Link className="text-navy-700 underline" href="/checklists">Voltar aos checklists</Link>
        <FilaOS ordens={ordens} rotaDetalhe="/os" solicitacoes />
      </div>
    </>
  )
}
