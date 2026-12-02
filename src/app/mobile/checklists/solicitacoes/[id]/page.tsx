import { notFound } from 'next/navigation'
import { DetalheOSMobile } from '@/components/operacional/DetalheOSMobile'
import { carregarDetalheOS } from '@/lib/actions/os-operacional'
import { exigirSolicitanteOS } from '@/lib/auth/sessao-operacional'

export default async function DetalheSolicitacaoMobile({ params }: { params: Promise<{ id: string }> }) {
  await exigirSolicitanteOS()
  const { id } = await params
  const dados = await carregarDetalheOS(id)
  if (!dados) notFound()
  return <DetalheOSMobile key={id} dados={dados} voltar="/mobile/checklists/solicitacoes" />
}
