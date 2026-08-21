import {
  redirect,
} from 'next/navigation'

import {
  Header,
} from '@/components/layout/Header'

import {
  Card,
} from '@/components/ui/Card'

import {
  TabelaOrdensSetor,
} from '@/components/operacional/PainelSetorOperacional'

import {
  carregarSetorOperacional,
} from '@/lib/actions/setores-operacionais'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'


export default async function
ManutencaoOrdensServicoPage() {

  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      'visualizar'
    )


  if (!acesso) {
    redirect('/dashboard')
  }


  const dados =
    await carregarSetorOperacional(
      'manutencao_cavalos'
    )


  return (
    <div className="
      flex flex-1 flex-col
    ">

      <Header
        title="Ordens de Serviço — Manutenção"
        subtitle="Consulta e acompanhamento das pendências encaminhadas à manutenção"
      />


      <div className="
        flex-1 p-6
      ">

        <Card>

          <div className="p-5">

            <TabelaOrdensSetor
              ordens={
                dados.ordens
              }
            />

          </div>

        </Card>

      </div>

    </div>
  )
}