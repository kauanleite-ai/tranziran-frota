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
ManutencaoCarretasPage() {

  const acesso =
    await obterAcessoModulo(
      'manutencao_carretas',
      'visualizar'
    )


  if (!acesso) {
    redirect('/dashboard')
  }


  const dados =
    await carregarSetorOperacional(
      'manutencao_carretas'
    )


  return (
    <div className="flex flex-1 flex-col">

      <Header
        title="Manutenção de Carretas"
        subtitle="Pendências, tratativas e acompanhamento das carretas"
      />

      <div className="flex-1 p-6">

        <PainelSetorOperacional
          dados={dados}
          rotaOrdens="/manutencao-carretas/os"
        />

      </div>

    </div>
  )
}