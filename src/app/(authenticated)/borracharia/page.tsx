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
BorrachariaPage() {

  const acesso =
    await obterAcessoModulo(
      'borracharia',
      'visualizar'
    )


  if (!acesso) {
    redirect('/dashboard')
  }


  const dados =
    await carregarSetorOperacional(
      'borracharia'
    )


  return (
    <div className="flex flex-1 flex-col">

      <Header
        title="Pneus / Borracharia"
        subtitle="Pendências de pneus, tratativas e acompanhamento operacional"
      />

      <div className="flex-1 p-6">

        <PainelSetorOperacional
          dados={dados}
          rotaOrdens="/borracharia/os"
        />

      </div>

    </div>
  )
}