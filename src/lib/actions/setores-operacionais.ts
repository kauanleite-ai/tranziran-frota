import 'server-only'

import {
  createClient,
} from '@/lib/supabase/server'


export type StatusOSOperacional =
  | 'aberta'
  | 'triagem'
  | 'em_execucao'
  | 'aguardando_peca'
  | 'aguardando_terceiro'
  | 'aguardando_validacao'
  | 'concluida'
  | 'cancelada'


export type PrioridadeOSOperacional =
  | 'baixa'
  | 'media'
  | 'alta'
  | 'critica'


export type VeiculoOSOperacional = {
  id: string
  placa: string
  codigo_frota: string | null
}


export type OrdemSetorOperacional = {
  id: string

  numero:
    number

  veiculo_id:
    string

  checklist_id:
    string | null

  origem_tipo:
    string

  titulo:
    string

  descricao:
    string | null

  prioridade:
    PrioridadeOSOperacional

  status:
    StatusOSOperacional

  bloqueia_veiculo:
    boolean

  prazo_em:
    string | null

  criado_em:
    string

  veiculo:
    VeiculoOSOperacional | null
}


export type DadosSetorOperacional = {
  modulo: {
    id: string
    codigo: string
    nome: string
  }

  ordens:
    OrdemSetorOperacional[]

  recentes:
    OrdemSetorOperacional[]

  pendentes:
    number

  criticas:
    number

  emAnalise:
    number

  emTratamento:
    number

  aguardando:
    number

  vencidas:
    number
}

export type OrdemOperacionalComProblema = OrdemSetorOperacional & {
  problema: string
  resolvida_em: string | null
  modulo: { nome: string } | null
}

type OrdemComProblemaBanco = OrdemSetorOperacional & {
  resolvida_em: string | null
  modulo: { nome: string } | null
  itens: {
    ordem: number
    metadata: { item_nome?: unknown; defeito_nome?: unknown } | null
    defeito: { nome: string } | null
  }[]
}


type OrdemBanco = {
  id: string

  numero:
    number

  veiculo_id:
    string

  checklist_id:
    string | null

  origem_tipo:
    string

  titulo:
    string

  descricao:
    string | null

  prioridade:
    PrioridadeOSOperacional

  status:
    StatusOSOperacional

  bloqueia_veiculo:
    boolean

  prazo_em:
    string | null

  criado_em:
    string
}

export async function carregarOrdensComProblema(moduloId: string | null, solicitante = false): Promise<OrdemOperacionalComProblema[]> {
  const supabase = await createClient()
  const ordens: OrdemOperacionalComProblema[] = []
  const tamanhoPagina = 300
  for (let inicio = 0; ; inicio += tamanhoPagina) {
    const consulta = supabase
      .from('ordens_trabalho')
      .select(`
        id, numero, veiculo_id, checklist_id, origem_tipo, titulo, descricao, prioridade,
        status, resolvida_em, bloqueia_veiculo, prazo_em, criado_em, veiculo:veiculos(id, placa, codigo_frota),
        modulo:modulos(nome),
        itens:ordem_servico_itens(ordem, metadata, defeito:manutencao_defeitos(nome))
      `)
    if (moduloId) consulta.eq('modulo_id', moduloId)
    if (solicitante) consulta.not('checklist_id', 'is', null)
    const { data, error } = await consulta.order('numero', { ascending: false })
      .range(inicio, inicio + tamanhoPagina - 1)
      .returns<OrdemComProblemaBanco[]>()
    if (error) throw new Error(error.message)
    for (const { itens, ...ordem } of data) {
      const problemas = itens.sort((a, b) => a.ordem - b.ordem).flatMap(item => {
        const nome = typeof item.metadata?.item_nome === 'string' ? item.metadata.item_nome : ''
        const defeito = typeof item.metadata?.defeito_nome === 'string'
          ? item.metadata.defeito_nome : item.defeito?.nome
        return [nome, defeito].filter(Boolean).join(' — ') || []
      })
      const problema = [...new Set(problemas)].join(' / ') || ordem.descricao?.trim() || ordem.titulo
      ordens.push({ ...ordem, problema })
    }
    if (data.length < tamanhoPagina) return ordens
  }
}


const STATUS_FINAL =
  new Set<
    StatusOSOperacional
  >([
    'concluida',
    'cancelada',
  ])


export async function
carregarSetorOperacional(
  codigoModulo: string
):
Promise<DadosSetorOperacional> {

  const supabase =
    await createClient()


  const {
    data: moduloData,
    error: moduloError,
  } =
    await supabase
      .from('modulos')
      .select(`
        id,
        codigo,
        nome
      `)
      .eq(
        'codigo',
        codigoModulo
      )
      .eq(
        'ativo',
        true
      )
      .maybeSingle()


  if (
    moduloError ||
    !moduloData
  ) {
    throw new Error(
      moduloError?.message ??
      `Módulo ${codigoModulo} não encontrado.`
    )
  }


  const modulo = {
    id:
      String(
        moduloData.id
      ),

    codigo:
      String(
        moduloData.codigo
      ),

    nome:
      String(
        moduloData.nome
      ),
  }


  const {
    data: ordensData,
    error: ordensError,
  } =
    await supabase
      .from(
        'ordens_trabalho'
      )
      .select(`
        id,
        numero,
        veiculo_id,
        checklist_id,
        origem_tipo,
        titulo,
        descricao,
        prioridade,
        status,
        bloqueia_veiculo,
        prazo_em,
        criado_em
      `)
      .eq(
        'modulo_id',
        modulo.id
      )
      .order(
        'criado_em',
        {
          ascending:
            false,
        }
      )
      .limit(
        300
      )


  if (ordensError) {
    throw new Error(
      ordensError.message
    )
  }


  const ordensBase =
    (
      ordensData ??
      []
    ) as unknown as
      OrdemBanco[]


  const veiculoIds =
    Array.from(
      new Set(
        ordensBase.map(
          (ordem) =>
            ordem.veiculo_id
        )
      )
    )


  let veiculos:
    VeiculoOSOperacional[] =
    []


  if (
    veiculoIds.length >
    0
  ) {

    const {
      data: veiculosData,
      error: veiculosError,
    } =
      await supabase
        .from(
          'veiculos'
        )
        .select(`
          id,
          placa,
          codigo_frota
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


    veiculos =
      (
        veiculosData ??
        []
      ) as unknown as
        VeiculoOSOperacional[]
  }


  const veiculoMap =
    new Map(
      veiculos.map(
        (veiculo) => [
          veiculo.id,
          veiculo,
        ]
      )
    )


  const ordens:
    OrdemSetorOperacional[] =
    ordensBase.map(
      (ordem) => ({
        ...ordem,

        veiculo:
          veiculoMap.get(
            ordem.veiculo_id
          ) ??
          null,
      })
    )


  const abertas =
    ordens.filter(
      (ordem) =>
        !STATUS_FINAL.has(
          ordem.status
        )
    )


  const agora =
    Date.now()


  return {
    modulo,

    ordens,

    recentes:
      ordens.slice(
        0,
        10
      ),

    pendentes:
      abertas.length,

    criticas:
      abertas.filter(
        (ordem) =>
          ordem.prioridade ===
          'critica'
      ).length,

    emAnalise:
      abertas.filter(
        (ordem) =>
          ordem.status ===
          'triagem'
      ).length,

    emTratamento:
      abertas.filter(
        (ordem) =>
          ordem.status ===
          'em_execucao'
      ).length,

    aguardando:
      abertas.filter(
        (ordem) =>
          ordem.status ===
            'aguardando_peca' ||
          ordem.status ===
            'aguardando_terceiro' ||
          ordem.status ===
            'aguardando_validacao'
      ).length,

    vencidas:
      abertas.filter(
        (ordem) => {

          if (
            !ordem.prazo_em
          ) {
            return false
          }

          return (
            new Date(
              ordem.prazo_em
            ).getTime() <
            agora
          )
        }
      ).length,
  }
}
