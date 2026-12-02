import { notFound } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { TabelaOrdensSetor } from '@/components/operacional/PainelSetorOperacional'
import { carregarSetorOperacional } from '@/lib/actions/setores-operacionais'
import { obterAcessoModulo } from '@/lib/auth/modulos'

export default async function AbastecimentoOS() {
  if (!await obterAcessoModulo('abastecimento')) notFound()
  const dados = await carregarSetorOperacional('abastecimento')
  return (
    <>
      <Header title="Ordens de Serviço — Abastecimento" subtitle="Fila de abastecimento" />
      <div className="p-6"><TabelaOrdensSetor ordens={dados.ordens} /></div>
    </>
  )
}
