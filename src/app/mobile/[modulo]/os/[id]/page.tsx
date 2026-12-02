import { notFound } from 'next/navigation'
import { DetalheOSMobile } from '@/components/operacional/DetalheOSMobile'
import { carregarDetalheOS } from '@/lib/actions/os-operacional'
import { exigirSetorMobile } from '@/lib/auth/sessao-operacional'

export default async function OrdemMobile({ params }: { params: Promise<{ modulo: string; id: string }> }) {
  const { modulo, id } = await params
  const { fila } = await exigirSetorMobile(modulo)
  const dados = await carregarDetalheOS(id, fila.codigo)
  if (!dados) notFound()
  return <DetalheOSMobile key={id} dados={dados} voltar={fila.href} />
}
