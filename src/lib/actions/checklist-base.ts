'use server'

import {
  createClient,
} from '@/lib/supabase/server'


export type FotoBaseSlot = {

  id:
    string

  perfil_id:
    string

  codigo:
    string

  nome:
    string

  descricao:
    string |
    null

  ordem:
    number

  obrigatoria:
    boolean
}


export async function listarFotosBasePerfil(
  perfilId:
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
        'checklist_perfil_foto_slots'
      )
      .select(
        `
        id,
        perfil_id,
        codigo,
        nome,
        descricao,
        ordem,
        obrigatoria
        `
      )
      .eq(
        'perfil_id',
        perfilId
      )
      .eq(
        'ativo',
        true
      )
      .order(
        'ordem',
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


  return (
    data ??
    []
  ) as
    FotoBaseSlot[]
}


export async function listarFotosBaseFaltantes(
  checklistId:
    string
) {

  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'listar_fotos_base_faltantes',
      {
        p_checklist_id:
          checklistId,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  return data ?? []
}


export async function associarFotoBaseChecklist(
  input: {

    checklistId:
      string

    slotId:
      string

    fotoId:
      string
  }
) {

  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'associar_foto_base_checklist',
      {

        p_checklist_id:
          input.checklistId,

        p_slot_id:
          input.slotId,

        p_foto_id:
          input.fotoId,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  return data
}


export async function carregarPoliticasFotoItens(
  itemIds:
    string[]
) {

  if (
    itemIds.length ===
      0
  ) {

    return []
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase
      .from(
        'checklist_item_foto_politicas'
      )
      .select(
        `
        item_id,
        exige_inicial,
        exige_periodico,
        exige_operacional,
        exige_se_nao_ok
        `
      )
      .in(
        'item_id',
        itemIds
      )


  if (error) {

    throw new Error(
      error.message
    )
  }


  return data ?? []
}