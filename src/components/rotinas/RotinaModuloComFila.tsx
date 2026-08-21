import {
  RotinaModuloClient,
} from '@/components/rotinas/RotinaModuloClient'

import {
  FilaOperacionalModulo,
} from '@/components/rotinas/FilaOperacionalModulo'

import {
  carregarFilaOperacionalModulo,
  type FilaOperacionalModulo as FilaOperacionalModuloData,
} from '@/lib/actions/fila-operacional'


interface Props {
  codigoModulo: string
  rotinas: unknown[]
  indisponivel?: string | null
}


export async function RotinaModuloComFila({
  codigoModulo,
  rotinas,
  indisponivel,
}: Props) {
  let fila:
    FilaOperacionalModuloData |
    null =
      null

  let indisponivelFila:
    string |
    null =
      null


  try {
    fila =
      await carregarFilaOperacionalModulo(
        codigoModulo
      )
  } catch (error) {
    indisponivelFila =
      error instanceof Error
        ? error.message
        : 'Fila operacional indisponível.'
  }


  return (
    <div className="space-y-5">

      <FilaOperacionalModulo
        fila={fila}
        indisponivel={
          indisponivelFila
        }
      />


      <RotinaModuloClient
        codigoModulo={
          codigoModulo
        }
        rotinas={
          rotinas as never
        }
        indisponivel={
          indisponivel
        }
      />

    </div>
  )
}