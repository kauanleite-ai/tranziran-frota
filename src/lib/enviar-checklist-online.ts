'use client'

import { finalizarChecklistOnline, type FinalizarChecklistInput } from '@/lib/actions/checklists'
import { clearChecklistAttempt, freezeChecklistAttempt } from '@/lib/checklist-submission-attempt'
import { createClient } from '@/lib/supabase/client'

export async function obterDonoDaTentativa() {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) throw new Error('Entre novamente para enviar o checklist.')
  return user.id
}

export async function enviarChecklistOnline(input: FinalizarChecklistInput) {
  const actor = await obterDonoDaTentativa()
  const frozen = freezeChecklistAttempt(window.sessionStorage, actor, input)
  // Uma rejeição de transporte deixa o payload no dispositivo. O próximo
  // pedido repete os mesmos dados e recupera o resultado da operação.
  const result = await finalizarChecklistOnline(frozen)
  if (result.ok || result.rolledBack) {
    clearChecklistAttempt(window.sessionStorage, actor, frozen.checklist_id!)
  }
  return result
}
