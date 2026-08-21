import 'server-only'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  consolidarEventosVida,
} from '@/lib/registro-vida/normalizar-eventos'


export type EventoRegistroVida = {
  id: string

  veiculo_id:
    string

  tipo_evento:
    string

  titulo:
    string

  descricao:
    string | null

  origem_tipo:
    string | null

  origem_id:
    string | null

  km:
    number | null

  data_evento:
    string

  veiculo:
    {
      id: string
      placa: string
      codigo_frota: string | null
      tipo: string | null
    } | null
}


type EventoBanco = {
  id: string
  veiculo_id: string
  tipo_evento: string
  titulo: string
  descricao: string | null
  origem_tipo: string | null
  origem_id: string | null
  km: number | null
  data_evento: string
}


type VeiculoBanco = {
  id: string
  placa: string
  codigo_frota: string | null
  tipo: string | null
}


export async function
carregarRegistroVida(
  limite = 200
):
Promise<EventoRegistroVida[]> {

  const supabase =
    await createClient()


  const {
    data: eventosData,
    error: eventosError,
  } =
    await supabase
      .from('eventos_vida')
      .select(`
        id,
        veiculo_id,
        tipo_evento,
        titulo,
        descricao,
        origem_tipo,
        origem_id,
        km,
        data_evento
      `)
      .order(
        'data_evento',
        {
          ascending:
            false,
        }
      )
      .limit(limite)


  if (eventosError) {

    throw new Error(
      eventosError.message
    )
  }


  const eventosBrutos =
    (
      eventosData ??
      []
    ) as unknown as EventoBanco[]


  const eventos =
    consolidarEventosVida(
      eventosBrutos
    )


  if (eventos.length === 0) {
    return []
  }


  const veiculoIds =
    Array.from(
      new Set(
        eventos.map(
          (evento) =>
            evento.veiculo_id
        )
      )
    )


  const {
    data: veiculosData,
    error: veiculosError,
  } =
    await supabase
      .from('veiculos')
      .select(`
        id,
        placa,
        codigo_frota,
        tipo
      `)
      .in(
        'id',
        veiculoIds
      )


  if (veiculosError) {

    throw new Error(
      veiculosError.message
    )
  }


  const veiculos =
    (
      veiculosData ??
      []
    ) as unknown as VeiculoBanco[]


  const veiculosMap =
    new Map(
      veiculos.map(
        (veiculo) => [
          veiculo.id,
          veiculo,
        ]
      )
    )


  return eventos.map(
    (evento) => ({
      ...evento,

      veiculo:
        veiculosMap.get(
          evento.veiculo_id
        ) ??
        null,
    })
  )
}