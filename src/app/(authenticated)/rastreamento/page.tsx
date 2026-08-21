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
RastreamentoPage() {

  const acesso =
    await obterAcessoModulo(
      'rastreamento',
      'visualizar'
    )


  if (!acesso) {

    redirect(
      '/dashboard'
    )
  }


  const dados =
    await carregarSetorOperacional(
      'rastreamento'
    )


  return (
    <div className="
      flex flex-1 flex-col
    ">

      <Header
        title="Rastreamento"
        subtitle="Pendências, dispositivos embarcados e tratativas da operação"
      />

      <div className="
        flex-1 p-6
      ">

        <PainelSetorOperacional
          dados={dados}
          rotaOrdens="/rastreamento/os"
        />

      </div>

    </div>
  )
}