import {
  Header,
} from '@/components/layout/Header'

import {
  RotinaModuloComFila,
} from '@/components/rotinas/RotinaModuloComFila'

import {
  RevisaoCavalosClient,
} from '@/components/rotinas/RevisaoCavalosClient'

import {
  listarRotinasDoModulo,
} from '@/lib/actions/rotinas'

import {
  listarPlanosRevisaoKm,
  listarRevisoesCavalos,
} from '@/lib/actions/revisoes'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'

import {
  redirect,
} from 'next/navigation'


export default async function
RotinaFrotaPage() {

  const acesso =
    await obterAcessoModulo(
      'frota',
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

  let indisponivelRotinas:
    string |
    null =
      null


  let planos:
    unknown[] =
      []

  let revisoes:
    unknown[] =
      []

  let indisponivelRevisoes:
    string |
    null =
      null


  try {

    rotinas =
      await listarRotinasDoModulo(
        'frota'
      )
  }
  catch (
    error
  ) {

    indisponivelRotinas =
      error instanceof Error
        ? error.message
        : 'Estrutura de rotinas indisponível.'
  }


  try {

    const [
      planosData,
      revisoesData,
    ] =
      await Promise.all([
        listarPlanosRevisaoKm(),
        listarRevisoesCavalos(),
      ])


    planos =
      planosData


    revisoes =
      revisoesData
  }
  catch (
    error
  ) {

    indisponivelRevisoes =
      error instanceof Error
        ? error.message
        : 'Estrutura de revisão indisponível.'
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
        title="Rotina da Frota"
        subtitle="Controle preventivo dos cavalos — lavagem, lubrificação, pneus e revisões"
      />


      <main
        className="
          flex-1
          space-y-5
          p-4
          md:p-6
        "
      >

        <RevisaoCavalosClient
          planos={
            planos as never
          }
          revisoes={
            revisoes as never
          }
          indisponivel={
            indisponivelRevisoes
          }
        />


        <RotinaModuloComFila
          codigoModulo="frota"
          rotinas={
            rotinas as never
          }
          indisponivel={
            indisponivelRotinas
          }
        />

      </main>

    </div>
  )
}