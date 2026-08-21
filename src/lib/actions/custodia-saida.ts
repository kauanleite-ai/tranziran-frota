'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'


export type CavaloCustodiaOption = {
  id: string
  placa: string
  codigo_frota: string | null
}


export type CustodiaSaidaData = {
  checklistId: string
  veiculoId: string
  placa: string
  codigoFrota: string | null
  perfilCodigo: string
  contextoCodigo: string
  contextoNome: string
  motoristaId: string
  motoristaNome: string
  km: number | null
  exigeCavalo: boolean
  cavalos: CavaloCustodiaOption[]
  custodiaJaAberta: boolean
  cicloId: string | null
}


export type ResultadoPosChecklist =
  | {
      precisaCustodia: false
      checklistId: string
    }
  | {
      precisaCustodia: true
      checklistId: string
      preparacao: CustodiaSaidaData
    }


export async function resolverPosChecklist(
  checklistId: string
): Promise<ResultadoPosChecklist> {

  const supabase =
    await createClient()


  const {
    data: { user },
  } =
    await supabase.auth.getUser()


  if (!user) {
    throw new Error(
      'Usuário não autenticado.'
    )
  }


  const {
    data: checklist,
    error: erroChecklist,
  } =
    await supabase
      .from('checklists')
      .select(`
        id,
        veiculo_id,
        motorista_id,
        checklist_perfil_id,
        contexto_id,
        tipo,
        status,
        km
      `)
      .eq(
        'id',
        checklistId
      )
      .single()


  if (erroChecklist) {
    throw new Error(
      erroChecklist.message
    )
  }


  if (
    checklist.status !==
      'concluido' ||
    !checklist.checklist_perfil_id ||
    !checklist.contexto_id
  ) {

    return {
      precisaCustodia: false,
      checklistId,
    }
  }


  const [
    perfilResultado,
    contextoResultado,
  ] =
    await Promise.all([

      supabase
        .from('checklist_perfis')
        .select(`
          id,
          codigo,
          nome
        `)
        .eq(
          'id',
          checklist.checklist_perfil_id
        )
        .single(),

      supabase
        .from('checklist_contextos')
        .select(`
          id,
          codigo,
          nome
        `)
        .eq(
          'id',
          checklist.contexto_id
        )
        .single(),
    ])


  if (perfilResultado.error) {
    throw new Error(
      perfilResultado.error.message
    )
  }


  if (contextoResultado.error) {
    throw new Error(
      contextoResultado.error.message
    )
  }


  const perfil =
    perfilResultado.data

  const contexto =
    contextoResultado.data


  const precisaCustodia =
    (
      perfil.codigo ===
        'carreta_p4' &&
      contexto.codigo ===
        'saida_p4'
    ) ||
    (
      (
        perfil.codigo ===
          'veiculo_leve_gol' ||
        perfil.codigo ===
          'veiculo_leve_fiorino'
      ) &&
      contexto.codigo ===
        'saida_veiculo'
    )


  if (!precisaCustodia) {

    return {
      precisaCustodia: false,
      checklistId,
    }
  }


  if (!checklist.motorista_id) {

    throw new Error(
      'Checklist de saída sem motorista/custodiante.'
    )
  }


  const [
    veiculoResultado,
    motoristaResultado,
    cicloResultado,
  ] =
    await Promise.all([

      supabase
        .from('veiculos')
        .select(`
          id,
          placa,
          codigo_frota
        `)
        .eq(
          'id',
          checklist.veiculo_id
        )
        .single(),

      supabase
        .from('motoristas')
        .select(`
          id,
          nome
        `)
        .eq(
          'id',
          checklist.motorista_id
        )
        .single(),

      supabase
        .from('ciclos_custodia')
        .select(`
          id,
          checklist_saida_id
        `)
        .eq(
          'veiculo_id',
          checklist.veiculo_id
        )
        .eq(
          'status',
          'aberto'
        )
        .maybeSingle(),
    ])


  if (veiculoResultado.error) {
    throw new Error(
      veiculoResultado.error.message
    )
  }


  if (motoristaResultado.error) {
    throw new Error(
      motoristaResultado.error.message
    )
  }


  if (cicloResultado.error) {
    throw new Error(
      cicloResultado.error.message
    )
  }


  const ciclo =
    cicloResultado.data


  if (
    ciclo &&
    ciclo.checklist_saida_id !==
      checklistId
  ) {

    throw new Error(
      'O equipamento já possui outra custódia aberta.'
    )
  }


  let cavalos:
    CavaloCustodiaOption[] =
      []


  if (
    perfil.codigo ===
      'carreta_p4'
  ) {

    const {
      data: perfilCavalo,
      error: erroPerfilCavalo,
    } =
      await supabase
        .from('checklist_perfis')
        .select('id')
        .eq(
          'codigo',
          'cavalo'
        )
        .eq(
          'ativo',
          true
        )
        .single()


    if (erroPerfilCavalo) {
      throw new Error(
        `Perfil Cavalo não localizado: ${erroPerfilCavalo.message}`
      )
    }


    const {
      data,
      error,
    } =
      await supabase
        .from('veiculos')
        .select(`
          id,
          placa,
          codigo_frota
        `)
        .eq(
          'checklist_perfil_id',
          perfilCavalo.id
        )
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


    cavalos =
      (
        data ??
        []
      ) as CavaloCustodiaOption[]
  }


  return {
    precisaCustodia: true,
    checklistId,

    preparacao: {
      checklistId,

      veiculoId:
        checklist.veiculo_id,

      placa:
        veiculoResultado.data.placa,

      codigoFrota:
        veiculoResultado.data.codigo_frota,

      perfilCodigo:
        perfil.codigo,

      contextoCodigo:
        contexto.codigo,

      contextoNome:
        contexto.nome,

      motoristaId:
        motoristaResultado.data.id,

      motoristaNome:
        motoristaResultado.data.nome,

      km:
        checklist.km,

      exigeCavalo:
        perfil.codigo ===
          'carreta_p4',

      cavalos,

      custodiaJaAberta:
        Boolean(ciclo),

      cicloId:
        ciclo?.id ??
        null,
    },
  }
}


export async function concluirCustodiaSaida(
  input: {
    checklistId: string
    cavaloId?: string | null
    observacao?: string
  }
) {

  const resolucao =
    await resolverPosChecklist(
      input.checklistId
    )


  if (!resolucao.precisaCustodia) {

    throw new Error(
      'Este checklist não abre custódia.'
    )
  }


  const p =
    resolucao.preparacao


  if (
    p.custodiaJaAberta &&
    p.cicloId
  ) {

    return {
      cicloId: p.cicloId,
      jaExistia: true,
    }
  }


  if (
    p.exigeCavalo &&
    !input.cavaloId
  ) {

    throw new Error(
      'Selecione o cavalo que está retirando a P4.'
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
          p.veiculoId,

        p_checklist_saida_id:
          p.checklistId,

        p_motorista_id:
          p.motoristaId,

        p_cavalo_id:
          p.exigeCavalo
            ? input.cavaloId ?? null
            : null,

        p_km_saida:
          p.exigeCavalo
            ? null
            : p.km,

        p_observacao:
          input.observacao?.trim() ||
          null,
      }
    )


  if (error) {
    throw new Error(
      error.message
    )
  }


  for (
    const path of [
      '/dashboard',
      '/veiculos',
      '/registro-vida',
      '/manutencao-carretas',
      '/abastecimento',
    ]
  ) {
    revalidatePath(path)
  }


  return {
    cicloId: data as string,
    jaExistia: false,
  }
}