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
RotinaAbastecimentoPage() {

  const acesso =
    await obterAcessoModulo(
      'abastecimento',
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
        'abastecimento'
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
        title="Rotina dos Veículos Leves"
        subtitle="Controle de lavagem, pneus e rotina preventiva de Gol e Fiorino"
      />


      <main
        className="
          flex-1
          p-4
          md:p-6
        "
      >

        <RotinaModuloComFila
          codigoModulo="abastecimento"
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