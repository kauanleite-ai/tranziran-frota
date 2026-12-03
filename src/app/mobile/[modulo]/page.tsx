import Link from 'next/link'
import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileShell } from '@/components/system/mobile/MobileShell'
import { FilaOS } from '@/components/operacional/FilaOS'
import { carregarOrdensComProblema } from '@/lib/actions/setores-operacionais'
import { exigirSetorMobile } from '@/lib/auth/sessao-operacional'

export default async function MobileModulePage({ params }: { params: Promise<{ modulo: string }> }) {
  const { modulo } = await params
  const { fila, filas } = await exigirSetorMobile(modulo)
  const ordens = await carregarOrdensComProblema(fila.modulo.id)
  return (
    <MobileShell rotaOrdens={fila.href}>
      <MobileHeader title={fila.modulo.nome} subtitle="Ordens de serviço" />
      <div className="space-y-4 p-4">
        {filas.length > 1 && <Link className="inline-flex min-h-11 items-center font-semibold text-navy-700" href="/mobile/setores">Trocar de setor</Link>}
        <FilaOS ordens={ordens} rotaDetalhe={`${fila.href}/os`} carretas={modulo === 'carretas'} podeAprovar={fila.podeAprovar} />
      </div>
    </MobileShell>
  )
}
