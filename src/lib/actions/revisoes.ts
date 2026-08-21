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


export type ConfigurarPlanoRevisaoInput = {

  veiculoId:
    string

  planoId:
    string

  kmUltimaRevisao?:
    number |
    null
}


export async function listarPlanosRevisaoKm() {

  const acesso =
    await obterAcessoModulo(
      'frota',
      'visualizar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem acesso à Frota.'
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
        'planos_revisao_km'
      )
      .select(
        `
        id,
        codigo,
        nome,
        fabricante_referencia,
        intervalo_km,
        observacao,
        ativo
        `
      )
      .eq(
        'ativo',
        true
      )
      .order(
        'fabricante_referencia'
      )
      .order(
        'intervalo_km'
      )


  if (error) {

    throw new Error(
      error.message
    )
  }


  return data ?? []
}


export async function listarRevisoesCavalos() {

  const acesso =
    await obterAcessoModulo(
      'frota',
      'visualizar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem acesso à Frota.'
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
        'vw_revisao_cavalos'
      )
      .select('*')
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


export async function configurarPlanoRevisaoCavalo(
  input:
    ConfigurarPlanoRevisaoInput
) {

  const acesso =
    await obterAcessoModulo(
      'frota',
      'editar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem permissão para configurar revisões.'
    )
  }


  if (
    !input.veiculoId ||
    !input.planoId
  ) {

    throw new Error(
      'Veículo e plano são obrigatórios.'
    )
  }


  if (
    input.kmUltimaRevisao !==
      undefined &&
    input.kmUltimaRevisao !==
      null &&
    (
      !Number.isFinite(
        input.kmUltimaRevisao
      ) ||
      input.kmUltimaRevisao <
        0
    )
  ) {

    throw new Error(
      'KM da última revisão é inválido.'
    )
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'configurar_plano_revisao_cavalo',
      {

        p_veiculo_id:
          input.veiculoId,

        p_plano_id:
          input.planoId,

        p_km_ultima_revisao:
          input.kmUltimaRevisao ??
          null,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidatePath(
    '/frota/rotina'
  )

  revalidatePath(
    '/veiculos'
  )

  revalidatePath(
    '/dashboard'
  )


  return data
}


export async function registrarMarcoRevisaoCavalo(
  input: {

    veiculoId:
      string

    kmRevisao:
      number
  }
) {

  const acesso =
    await obterAcessoModulo(
      'frota',
      'editar'
    )


  if (!acesso) {

    throw new Error(
      'Usuário sem permissão para registrar revisão.'
    )
  }


  if (
    !Number.isFinite(
      input.kmRevisao
    ) ||
    input.kmRevisao <
      0
  ) {

    throw new Error(
      'KM da revisão é inválido.'
    )
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'registrar_marco_revisao_cavalo',
      {

        p_veiculo_id:
          input.veiculoId,

        p_km_revisao:
          input.kmRevisao,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidatePath(
    '/frota/rotina'
  )

  revalidatePath(
    '/veiculos'
  )

  revalidatePath(
    '/registro-vida'
  )

  revalidatePath(
    '/dashboard'
  )


  return data
}