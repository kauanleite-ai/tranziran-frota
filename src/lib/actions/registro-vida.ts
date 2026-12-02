import 'server-only'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  consolidarEventosVida,
} from '@/lib/registro-vida/normalizar-eventos'


export type EventoRegistroVida = {
  id: string
  autor: string | null
  evidencias: { nome: string; url: string }[]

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
  usuario_id: string | null
  anexos: { storage_path: string; nome_original: string }[]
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
  limite = 200,
  placa?: string
):
Promise<EventoRegistroVida[]> {

  const supabase =
    await createClient()

  let idsFiltro: string[] | undefined
  if (placa) {
    const compacta = placa.replaceAll('-', '')
    const comHifen = compacta.replace(/^([A-Z]{3})([0-9][A-Z0-9][0-9]{2})$/, '$1-$2')
    const { data, error } = await supabase.from('veiculos').select('id').in('placa', [...new Set([placa, compacta, comHifen])])
    if (error) throw new Error(error.message)
    idsFiltro = data.map(veiculo => veiculo.id)
    if (idsFiltro.length === 0) return []
  }

  const consulta = supabase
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
        data_evento,
        usuario_id,
        anexos:eventos_vida_anexos(storage_path,nome_original)
      `)
      .order(
        'data_evento',
        {
          ascending:
            false,
        }
      )
      .limit(limite)

  if (idsFiltro) consulta.in('veiculo_id', idsFiltro)
  const { data: eventosData, error: eventosError } = await consulta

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

  const idsAutores = [...new Set(eventos.flatMap(evento => evento.usuario_id ? [evento.usuario_id] : []))]
  const anexosOs = (evento: EventoBanco) =>
    evento.tipo_evento === 'ordem_servico_tratativa' ? evento.anexos : []
  const caminhos = [...new Set(eventos.flatMap(evento => anexosOs(evento).map(anexo => anexo.storage_path)))]
  const [perfis, arquivos] = await Promise.all([
    idsAutores.length
      ? supabase.from('usuarios_perfis').select('user_id,nome').in('user_id', idsAutores)
      : { data: [] },
    caminhos.length
      ? supabase.storage.from('os-evidencias').createSignedUrls(caminhos, 600)
      : { data: [] },
  ])
  const autores = new Map((perfis.data ?? []).map(perfil => [perfil.user_id, perfil.nome]))
  const evidencias = new Map((arquivos.data ?? []).map(arquivo => [arquivo.path, arquivo.signedUrl]))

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
      autor: evento.usuario_id ? autores.get(evento.usuario_id) ?? null : null,
      evidencias: anexosOs(evento).flatMap(anexo => {
        const url = evidencias.get(anexo.storage_path)
        return url ? [{ nome: anexo.nome_original, url }] : []
      }),

      veiculo:
        veiculosMap.get(
          evento.veiculo_id
        ) ??
        null,
    })
  )
}
