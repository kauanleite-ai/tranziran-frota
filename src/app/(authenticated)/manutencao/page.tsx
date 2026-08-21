import {
  redirect,
} from 'next/navigation'

import {
  Header,
} from '@/components/layout/Header'

import {
  PainelSetorOperacional,
} from '@/components/operacional/PainelSetorOperacional'

import {
  carregarSetorOperacional,
} from '@/lib/actions/setores-operacionais'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'


export default async function
ManutencaoPage() {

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
        title="Manutenção"
        subtitle="Pendências, tratativas e acompanhamento operacional"
      />


      <div className="
        flex-1 p-6
      ">

        <PainelSetorOperacional
          dados={dados}
          rotaOrdens="/manutencao/os"
        />

      </div>

    </div>
  )
}