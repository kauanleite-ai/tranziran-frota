'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { PRIORIDADES_CARRETAS } from '@/lib/carretas-impressao'

export async function alterarPrioridadeCarretas(id: string, prioridade: string) {
  if (!Object.hasOwn(PRIORIDADES_CARRETAS, prioridade)) {
    return { erro: 'Prioridade inválida.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc('priorizar_os_carretas', {
    p_ordem_id: id,
    p_prioridade: prioridade,
  })
  if (error) {
    return { erro: 'Não foi possível alterar a prioridade desta OS.' }
  }

  revalidatePath('/manutencao-carretas/os')
  revalidatePath('/mobile/carretas')
  revalidatePath(`/os/${id}`)
  revalidatePath('/registro-vida')
  return { erro: null }
}
