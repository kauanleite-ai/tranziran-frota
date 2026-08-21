import {
  Header,
} from '@/components/layout/Header'

import {
  RotinaModuloComFila,
} from '@/components/rotinas/RotinaModuloComFila'

import {
  listarRotinasDoModulo,
} from '@/lib/actions/rotinas'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'

import {
  redirect,
} from 'next/navigation'


export default async function
RotinaCarretasPage() {

  const acesso =
    await obterAcessoModulo(
      'manutencao_carretas',
      'visualizar'
    )


  if (!acesso) {

    redirect(
      '/dashboard'
    )
  }


  let rotinas:
    unknown[] =
      []

  let indisponivel:
    string |
    null =
      null


  try {

    rotinas =
      await listarRotinasDoModulo(
        'manutencao_carretas'
      )
  }
  catch (
    error
  ) {

    indisponivel =
      error instanceof Error
        ? error.message
        : 'Estrutura de rotinas indisponível.'
  }


  return (

    <div
      className="
        flex
        flex-1
        flex-col
      "
    >

      <Header
        title="Rotina das Carretas"
        subtitle="Lubrificação, pneus e manutenção preventiva dos implementos"
      />


      <main
        className="
          flex-1
          p-4
          md:p-6
        "
      >

        <RotinaModuloComFila
          codigoModulo="manutencao_carretas"
          rotinas={
            rotinas as never
          }
          indisponivel={
            indisponivel
          }
        />

      </main>

    </div>
  )
}