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


export type AbrirCustodiaInput = {

  veiculoId:
    string

  checklistSaidaId:
    string

  motoristaId:
    string

  cavaloId?:
    string |
    null

  kmSaida?:
    number |
    null

  observacao?:
    string
}


export type TransferirCustodiaInput = {

  cicloId:
    string

  novoMotoristaId:
    string

  novoCavaloId?:
    string |
    null

  semDivergencias:
    boolean

  km?:
    number |
    null

  observacao?:
    string
}


export type EncerrarCustodiaInput = {

  cicloId:
    string

  kmRetorno?:
    number |
    null

  semDivergencias:
    boolean

  observacao?:
    string
}


export async function listarCustodiasAbertas(
  codigoModulo:
    'abastecimento' |
    'manutencao_carretas'
) {

  const acesso =
    await obterAcessoModulo(
      codigoModulo,
      'visualizar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem acesso ao controle de custódia.'
    )
  }


  const supabase =
    await createClient()


  const {
    data:
      perfis,
    error:
      errPerfis,
  } =
    await supabase
      .from(
        'checklist_perfis'
      )
      .select(
        'id, codigo, nome'
      )
      .eq(
        'controlador_modulo_id',
        acesso.modulo.id
      )


  if (errPerfis) {

    throw new Error(
      errPerfis.message
    )
  }


  const ids =
    (
      perfis ??
      []
    )
      .map(
        (
          perfil
        ) =>
          perfil.id
      )


  if (
    ids.length ===
      0
  ) {

    return []
  }


  const {
    data,
    error,
  } =
    await supabase
      .from(
        'ciclos_custodia'
      )
      .select('*')
      .eq(
        'status',
        'aberto'
      )
      .in(
        'checklist_perfil_id',
        ids
      )
      .order(
        'aberto_em',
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


export async function buscarCustodiaAbertaVeiculo(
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
        'ciclos_custodia'
      )
      .select('*')
      .eq(
        'veiculo_id',
        veiculoId
      )
      .eq(
        'status',
        'aberto'
      )
      .maybeSingle()


  if (error) {

    throw new Error(
      error.message
    )
  }


  return data
}


export async function abrirCustodia(
  input:
    AbrirCustodiaInput
) {

  if (
    !input.motoristaId
  ) {

    throw new Error(
      'Motorista/custodiante é obrigatório.'
    )
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'abrir_ciclo_custodia',
      {

        p_veiculo_id:
          input.veiculoId,

        p_checklist_saida_id:
          input
            .checklistSaidaId,

        p_motorista_id:
          input.motoristaId,

        p_cavalo_id:
          input.cavaloId ??
          null,

        p_km_saida:
          input.kmSaida ??
          null,

        p_observacao:
          input
            .observacao
            ?.trim() ||
          null,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidarCustodia()


  return data
}


export async function transferirCustodia(
  input:
    TransferirCustodiaInput
) {

  if (
    !input.novoMotoristaId
  ) {

    throw new Error(
      'Novo custodiante é obrigatório.'
    )
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'transferir_ciclo_custodia',
      {

        p_ciclo_id:
          input.cicloId,

        p_novo_motorista_id:
          input
            .novoMotoristaId,

        p_novo_cavalo_id:
          input
            .novoCavaloId ??
          null,

        p_sem_divergencias:
          input
            .semDivergencias,

        p_km:
          input.km ??
          null,

        p_observacao:
          input
            .observacao
            ?.trim() ||
          null,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidarCustodia()


  return data
}


export async function encerrarCustodia(
  input:
    EncerrarCustodiaInput
) {

  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'encerrar_ciclo_custodia',
      {

        p_ciclo_id:
          input.cicloId,

        p_km_retorno:
          input
            .kmRetorno ??
          null,

        p_sem_divergencias:
          input
            .semDivergencias,

        p_observacao:
          input
            .observacao
            ?.trim() ||
          null,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidarCustodia()


  return data
}


function revalidarCustodia() {

  revalidatePath(
    '/dashboard'
  )

  revalidatePath(
    '/veiculos'
  )

  revalidatePath(
    '/manutencao-carretas'
  )

  revalidatePath(
    '/registro-vida'
  )
}