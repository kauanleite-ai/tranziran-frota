'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'


const PERFIS_NUCLEO = [
  'cavalo',
  'carreta_p4',
  'veiculo_leve_gol',
  'veiculo_leve_fiorino',
] as const


export type PerfilNucleoCodigo =
  typeof PERFIS_NUCLEO[number]


export type PerfilDiagnostico = {
  codigo: PerfilNucleoCodigo

  perfil_id: string | null
  perfil_nome: string | null

  ativo: boolean

  intervalo_dias: number | null
  exige_inicial: boolean | null
  permite_operacional: boolean | null

  template_id: string | null
  template_codigo: string | null
  template_nome: string | null
  template_revisao: string | null
  template_esperado: string

  versao_publicada: boolean

  controlador_id: string | null
  controlador_codigo: string | null
  controlador_nome: string | null
  controlador_esperado: string

  layout_mobile: string | null
  layout_esperado: string

  contextos_ativos: number

  veiculos_ativos: number

  ok: boolean
}


export type DiagnosticoPerfisChecklist = {
  perfis: PerfilDiagnostico[]

  perfis_ok: number

  total_perfis_nucleo: number

  estrutura_pronta: boolean

  veiculos_ativos_sem_perfil: number

  veiculos_ativos_perfil_fora_nucleo: number
}


export type PerfilChecklistOpcao = {
  id: string
  codigo: string
  nome: string
  ativo: boolean
}


export type VeiculoPerfilChecklist = {
  id: string

  placa: string

  codigo_frota: string | null

  tipo: string

  fabricante: string | null

  modelo: string | null

  status: string

  checklist_perfil_id: string | null

  perfil_codigo: string | null

  perfil_nome: string | null

  perfil_nucleo: boolean
}


export type HistoricoPerfilChecklist = {
  id: string

  veiculo_id: string

  placa: string

  perfil_anterior_id: string | null
  perfil_anterior_nome: string | null

  perfil_novo_id: string | null
  perfil_novo_nome: string | null

  motivo: string | null

  alterado_por: string | null

  alterado_em: string
}


export type ConfiguracaoPerfisChecklist = {
  diagnostico: DiagnosticoPerfisChecklist

  perfis: PerfilChecklistOpcao[]

  veiculos: VeiculoPerfilChecklist[]

  historico: HistoricoPerfilChecklist[]
}


async function exigirAdmin() {
  const supabase =
    await createClient()

  const {
    data: {
      user,
    },
  } =
    await supabase
      .auth
      .getUser()


  if (!user) {
    throw new Error(
      'Usuário não autenticado.'
    )
  }


  const {
    data: perfil,
    error,
  } =
    await supabase
      .from(
        'usuarios_perfis'
      )
      .select(`
        perfil,
        ativo
      `)
      .eq(
        'user_id',
        user.id
      )
      .maybeSingle()


  if (
    error ||
    !perfil ||
    perfil.ativo === false ||
    perfil.perfil !== 'admin'
  ) {
    throw new Error(
      'Somente administrador pode acessar esta configuração.'
    )
  }


  return {
    supabase,
    user,
  }
}


export async function
carregarConfiguracaoPerfisChecklist():
Promise<ConfiguracaoPerfisChecklist> {
  const {
    supabase,
  } =
    await exigirAdmin()


  const [
    diagnosticoResultado,
    perfisResultado,
    veiculosResultado,
    historicoResultado,
  ] =
    await Promise.all([

      supabase.rpc(
        'diagnosticar_configuracao_perfis_checklist'
      ),

      supabase
        .from(
          'checklist_perfis'
        )
        .select(`
          id,
          codigo,
          nome,
          ativo
        `)
        .order(
          'ordem',
          {
            ascending:
              true,
          }
        ),

      supabase
        .from(
          'veiculos'
        )
        .select(`
          id,
          placa,
          codigo_frota,
          tipo,
          fabricante,
          modelo,
          status,
          checklist_perfil_id
        `)
        .order(
          'placa',
          {
            ascending:
              true,
          }
        ),

      supabase
        .from(
          'veiculo_checklist_perfil_historico'
        )
        .select(`
          id,
          veiculo_id,
          perfil_anterior_id,
          perfil_novo_id,
          motivo,
          alterado_por,
          alterado_em
        `)
        .order(
          'alterado_em',
          {
            ascending:
              false,
          }
        )
        .limit(
          50
        ),
    ])


  if (
    diagnosticoResultado.error
  ) {
    throw new Error(
      diagnosticoResultado
        .error
        .message
    )
  }


  if (
    perfisResultado.error
  ) {
    throw new Error(
      perfisResultado
        .error
        .message
    )
  }


  if (
    veiculosResultado.error
  ) {
    throw new Error(
      veiculosResultado
        .error
        .message
    )
  }


  if (
    historicoResultado.error
  ) {
    throw new Error(
      historicoResultado
        .error
        .message
    )
  }


  const todosPerfis =
    (
      perfisResultado.data ??
      []
    ) as PerfilChecklistOpcao[]


  const perfilMap =
    new Map(
      todosPerfis.map(
        (perfil) => [
          perfil.id,
          perfil,
        ]
      )
    )


  const perfisNucleo =
    todosPerfis
      .filter(
        (perfil) =>
          PERFIS_NUCLEO.includes(
            perfil.codigo as
              PerfilNucleoCodigo
          ) &&
          perfil.ativo
      )


  const veiculos =
    (
      veiculosResultado.data ??
      []
    )
      .map(
        (veiculo) => {
          const perfil =
            veiculo
              .checklist_perfil_id
              ? perfilMap.get(
                  veiculo
                    .checklist_perfil_id
                )
              : null


          return {
            ...veiculo,

            perfil_codigo:
              perfil?.codigo ??
              null,

            perfil_nome:
              perfil?.nome ??
              null,

            perfil_nucleo:
              Boolean(
                perfil &&
                PERFIS_NUCLEO.includes(
                  perfil.codigo as
                    PerfilNucleoCodigo
                )
              ),
          }
        }
      ) as
        VeiculoPerfilChecklist[]


  const veiculoMap =
    new Map(
      veiculos.map(
        (veiculo) => [
          veiculo.id,
          veiculo,
        ]
      )
    )


  const historico =
    (
      historicoResultado.data ??
      []
    )
      .map(
        (item) => ({
          ...item,

          placa:
            veiculoMap.get(
              item.veiculo_id
            )?.placa ??
            'Veículo',

          perfil_anterior_nome:
            item.perfil_anterior_id
              ? perfilMap.get(
                  item
                    .perfil_anterior_id
                )?.nome ??
                null
              : null,

          perfil_novo_nome:
            item.perfil_novo_id
              ? perfilMap.get(
                  item
                    .perfil_novo_id
                )?.nome ??
                null
              : null,
        })
      ) as
        HistoricoPerfilChecklist[]


  return {
    diagnostico:
      diagnosticoResultado.data as
        unknown as
        DiagnosticoPerfisChecklist,

    perfis:
      perfisNucleo,

    veiculos,

    historico,
  }
}


export async function
atribuirPerfilChecklistVeiculo(
  input: {
    veiculoId: string

    perfilId:
      string |
      null

    motivo?:
      string
  }
) {
  if (!input.veiculoId) {
    throw new Error(
      'Veículo não informado.'
    )
  }


  const {
    supabase,
  } =
    await exigirAdmin()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'atribuir_perfil_checklist_veiculo',
      {
        p_veiculo_id:
          input.veiculoId,

        p_perfil_id:
          input.perfilId,

        p_motivo:
          input
            .motivo
            ?.trim() ||
          'Alteração administrativa em Configurações → Perfis de Checklist.',
      }
    )


  if (error) {
    throw new Error(
      error.message
    )
  }


  for (
    const path of [
      '/configuracoes/perfis-checklist',
      '/veiculos',
      '/checklists',
      '/mobile/checklists',
      '/mobile/checklists/novo',
      '/frota/rotina',
      '/manutencao-carretas/rotina',
      '/abastecimento/rotina',
    ]
  ) {
    revalidatePath(
      path
    )
  }


  return data
}