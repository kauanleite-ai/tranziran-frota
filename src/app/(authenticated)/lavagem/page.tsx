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
LavagemPage() {

  const acesso =
    await obterAcessoModulo(
      'lavagem',
      'visualizar'
    )


  if (!acesso) {
    redirect('/dashboard')
  }


  const dados =
    await carregarSetorOperacional(
      'lavagem'
    )


  return (
    <div className="flex flex-1 flex-col">

      <Header
        title="Lavagem"
        subtitle="Pendências de conservação, limpeza e tratativas da frota"
      />

      <div className="flex-1 p-6">

        <PainelSetorOperacional
          dados={dados}
          rotaOrdens="/lavagem/os"
        />

      </div>

    </div>
  )
}