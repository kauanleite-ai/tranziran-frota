'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'


export type StatusRotina =
  | 'inativa'
  | 'sem_base'
  | 'vencida'
  | 'proxima'
  | 'em_dia'


export type RegistrarExecucaoRotinaInput = {

  rotinaVeiculoId:
    string

  codigoModulo:
    string

  km?:
    number

  observacao?:
    string

  evidencias?:
    Array<{
      storage_path:
        string

      nome_original:
        string
    }>
}


export async function listarRotinasDoModulo(
  codigoModulo:
    string
) {

  const acesso =
    await obterAcessoModulo(
      codigoModulo,
      'visualizar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem acesso a este módulo.'
    )
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase
      .from(
        'vw_rotinas_veiculo_status'
      )
      .select('*')
      .eq(
        'modulo_gestor_codigo',
        codigoModulo
      )
      .order(
        'placa',
        {
          ascending:
            true,
        }
      )


  if (error) {

    throw new Error(
      error.message
    )
  }


  return data ?? []
}


export async function listarRotinasDoVeiculo(
  veiculoId:
    string
) {

  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase
      .from(
        'vw_rotinas_veiculo_status'
      )
      .select('*')
      .eq(
        'veiculo_id',
        veiculoId
      )
      .order(
        'rotina_nome',
        {
          ascending:
            true,
        }
      )


  if (error) {

    throw new Error(
      error.message
    )
  }


  return data ?? []
}


export async function registrarExecucaoRotina(
  input:
    RegistrarExecucaoRotinaInput
) {

  const acesso =
    await obterAcessoModulo(
      input.codigoModulo,
      'editar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem permissão para executar esta rotina.'
    )
  }


  if (
    input.km !==
      undefined &&
    (
      !Number.isFinite(
        input.km
      ) ||
      input.km <
        0
    )
  ) {

    throw new Error(
      'KM informado é inválido.'
    )
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'registrar_execucao_rotina',
      {

        p_rotina_veiculo_id:
          input
            .rotinaVeiculoId,

        p_km:
          input.km ??
          null,

        p_observacao:
          input
            .observacao
            ?.trim() ||
          null,

        p_evidencias:
          input
            .evidencias ??
          [],
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidatePath(
    '/dashboard'
  )

  revalidatePath(
    '/veiculos'
  )

  revalidatePath(
    '/manutencao'
  )

  revalidatePath(
    '/manutencao-carretas'
  )

  revalidatePath(
    '/borracharia'
  )

  revalidatePath(
    '/lavagem'
  )


  return data
}


export async function configurarIntervaloRotinaVeiculo(
  input: {

    rotinaVeiculoId:
      string

    codigoModulo:
      string

    intervaloDias?:
      number |
      null

    intervaloKm?:
      number |
      null
  }
) {

  const acesso =
    await obterAcessoModulo(
      input.codigoModulo,
      'editar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem permissão para configurar esta rotina.'
    )
  }


  if (
    input.intervaloDias !==
      undefined &&
    input.intervaloDias !==
      null &&
    input.intervaloDias <=
      0
  ) {

    throw new Error(
      'Intervalo em dias inválido.'
    )
  }


  if (
    input.intervaloKm !==
      undefined &&
    input.intervaloKm !==
      null &&
    input.intervaloKm <=
      0
  ) {

    throw new Error(
      'Intervalo em KM inválido.'
    )
  }


  const supabase =
    await createClient()


  const {
    error:
      errUpdate,
  } =
    await supabase
      .from(
        'rotinas_veiculo'
      )
      .update(
        {

          intervalo_dias_override:
            input
              .intervaloDias ??
            null,

          intervalo_km_override:
            input
              .intervaloKm ??
            null,

          atualizado_em:
            new Date()
              .toISOString(),
        }
      )
      .eq(
        'id',
        input
          .rotinaVeiculoId
      )


  if (errUpdate) {

    throw new Error(
      errUpdate.message
    )
  }


  const {
    error:
      errRecalculo,
  } =
    await supabase.rpc(
      'recalcular_rotina_veiculo',
      {
        p_rotina_veiculo_id:
          input
            .rotinaVeiculoId,
      }
    )


  if (errRecalculo) {

    throw new Error(
      errRecalculo.message
    )
  }


  revalidatePath(
    '/dashboard'
  )

  revalidatePath(
    '/veiculos'
  )
}