'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { obterAcessoModulo } from '@/lib/auth/modulos'
import type {
  NovaOrdemServicoInput,
  OrdemServicoResumo,
  PainelManutencao,
  PrioridadeOS,
  StatusOS,
  VeiculoResumoOS,
} from '@/types/manutencao'

type OrdemRow = {
  id: string
  numero: number
  veiculo_id: string
  titulo: string
  descricao: string | null
  prioridade: PrioridadeOS
  status: StatusOS
  bloqueia_veiculo: boolean
  km_abertura: number | null
  prazo_em: string | null
  data_inicio: string | null
  data_conclusao: string | null
  criado_em: string
  atualizado_em: string
}

type VeiculoRow = {
  id: string
  placa: string
  codigo_frota: string | null
  fabricante: string | null
  modelo: string | null
}

async function enriquecerOrdens(
  ordens: OrdemRow[]
): Promise<OrdemServicoResumo[]> {
  if (
    ordens.length === 0
  ) {
    return []
  }

  const supabase =
    await createClient()

  const veiculoIds = [
    ...new Set(
      ordens.map(
        (ordem) =>
          ordem.veiculo_id
      )
    ),
  ]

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
        fabricante,
        modelo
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
    (veiculosData ?? []) as
      VeiculoRow[]

  const veiculoMap =
    new Map(
      veiculos.map(
        (veiculo) => [
          veiculo.id,
          veiculo,
        ]
      )
    )

  return ordens.map(
    (ordem) => ({
      ...ordem,

      veiculo:
        veiculoMap.get(
          ordem.veiculo_id
        ) ?? null,
    })
  )
}

export async function carregarPainelManutencao():
Promise<PainelManutencao> {
  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      'visualizar'
    )

  if (!acesso) {
    throw new Error(
      'Sem permissão para acessar Manutenção.'
    )
  }

  const supabase =
    await createClient()

  const {
    data,
    error,
  } =
    await supabase
      .from('ordens_trabalho')
      .select(`
        id,
        numero,
        veiculo_id,
        titulo,
        descricao,
        prioridade,
        status,
        bloqueia_veiculo,
        km_abertura,
        prazo_em,
        data_inicio,
        data_conclusao,
        criado_em,
        atualizado_em
      `)
      .eq(
        'modulo_id',
        acesso.modulo.id
      )
      .order(
        'criado_em',
        {
          ascending: false,
        }
      )
      .limit(1000)

  if (error) {
    throw new Error(
      error.message
    )
  }

  const ordens =
    (data ?? []) as
      OrdemRow[]

  const encerradas =
    new Set([
      'concluida',
      'cancelada',
    ])

  const abertas =
    ordens.filter(
      (ordem) =>
        !encerradas.has(
          ordem.status
        )
    )

  const agora =
    Date.now()

  const recentes =
    await enriquecerOrdens(
      ordens.slice(0, 8)
    )

  return {
    abertas:
      abertas.length,

    emAnalise:
      abertas.filter(
        (ordem) =>
          ordem.status ===
          'triagem'
      ).length,

    emManutencao:
      abertas.filter(
        (ordem) =>
          ordem.status ===
          'em_execucao'
      ).length,

    aguardando:
      abertas.filter(
        (ordem) =>
          [
            'aguardando_peca',
            'aguardando_terceiro',
            'aguardando_validacao',
          ].includes(
            ordem.status
          )
      ).length,

    vencidas:
      abertas.filter(
        (ordem) =>
          Boolean(
            ordem.prazo_em
          ) &&
          new Date(
            ordem.prazo_em as string
          ).getTime() <
            agora
      ).length,

    recentes,
  }
}

export async function listarOrdensServicoManutencao():
Promise<OrdemServicoResumo[]> {
  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      'visualizar'
    )

  if (!acesso) {
    throw new Error(
      'Sem permissão para visualizar Ordens de Serviço.'
    )
  }

  const supabase =
    await createClient()

  const {
    data,
    error,
  } =
    await supabase
      .from('ordens_trabalho')
      .select(`
        id,
        numero,
        veiculo_id,
        titulo,
        descricao,
        prioridade,
        status,
        bloqueia_veiculo,
        km_abertura,
        prazo_em,
        data_inicio,
        data_conclusao,
        criado_em,
        atualizado_em
      `)
      .eq(
        'modulo_id',
        acesso.modulo.id
      )
      .order(
        'criado_em',
        {
          ascending: false,
        }
      )
      .limit(500)

  if (error) {
    throw new Error(
      error.message
    )
  }

  return enriquecerOrdens(
    (data ?? []) as
      OrdemRow[]
  )
}

export async function listarVeiculosParaOS():
Promise<VeiculoResumoOS[]> {
  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      'criar'
    )

  if (!acesso) {
    throw new Error(
      'Sem permissão para criar Ordem de Serviço.'
    )
  }

  const supabase =
    await createClient()

  const {
    data,
    error,
  } =
    await supabase
      .from('veiculos')
      .select(`
        id,
        placa,
        codigo_frota,
        fabricante,
        modelo
      `)
      .eq(
        'status',
        'ativo'
      )
      .order(
        'placa',
        {
          ascending: true,
        }
      )

  if (error) {
    throw new Error(
      error.message
    )
  }

  return (
    (data ?? []) as
      VeiculoRow[]
  )
}

export async function criarOrdemServico(
  input: NovaOrdemServicoInput
) {
  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      'criar'
    )

  if (!acesso) {
    throw new Error(
      'Sem permissão para criar Ordem de Serviço.'
    )
  }

  if (
    !acesso.modulo.setor_id
  ) {
    throw new Error(
      'O módulo de Manutenção não possui setor configurado.'
    )
  }

  const titulo =
    input.titulo.trim()

  const descricao =
    input.descricao.trim()

  if (!input.veiculo_id) {
    throw new Error(
      'Selecione o veículo.'
    )
  }

  if (
    titulo.length < 3
  ) {
    throw new Error(
      'Informe um título válido para a OS.'
    )
  }

  const prioridades:
    PrioridadeOS[] = [
      'baixa',
      'media',
      'alta',
      'critica',
    ]

  if (
    !prioridades.includes(
      input.prioridade
    )
  ) {
    throw new Error(
      'Prioridade inválida.'
    )
  }

  let prazoEm:
    string | null = null

  if (input.prazo_em) {
    const prazo =
      new Date(
        input.prazo_em
      )

    if (
      Number.isNaN(
        prazo.getTime()
      )
    ) {
      throw new Error(
        'Prazo inválido.'
      )
    }

    prazoEm =
      prazo.toISOString()
  }

  const supabase =
    await createClient()

  const {
    data: veiculo,
    error: veiculoError,
  } =
    await supabase
      .from('veiculos')
      .select('id')
      .eq(
        'id',
        input.veiculo_id
      )
      .eq(
        'status',
        'ativo'
      )
      .maybeSingle()

  if (
    veiculoError ||
    !veiculo
  ) {
    throw new Error(
      'Veículo não encontrado ou inativo.'
    )
  }

  const {
    data,
    error,
  } =
    await supabase
      .from('ordens_trabalho')
      .insert({
        veiculo_id:
          input.veiculo_id,

        setor_id:
          acesso.modulo.setor_id,

        modulo_id:
          acesso.modulo.id,

        origem_tipo:
          'manual',

        titulo,

        descricao:
          descricao ||
          null,

        prioridade:
          input.prioridade,

        status:
          'aberta',

        bloqueia_veiculo:
          false,

        km_abertura:
          input.km_abertura,

        prazo_em:
          prazoEm,

        aberta_por:
          acesso.userId,
      })
      .select(
        'id, numero'
      )
      .single()

  if (error) {
    throw new Error(
      error.message
    )
  }

  revalidatePath(
    '/manutencao'
  )

  revalidatePath(
    '/manutencao/os'
  )

  return {
    id:
      data.id,

    numero:
      data.numero,
  }
}