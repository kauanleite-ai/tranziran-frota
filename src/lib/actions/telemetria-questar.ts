'use server'
import { createClient } from '@/lib/supabase/server'
import { syncQuestarOdometer } from '@/lib/telemetria/sincronizar-questar'

async function requireChecklistAdmin() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) throw new Error('Autenticação obrigatória.')
  const { data: profile, error: roleError } = await supabase.from('usuarios_perfis')
    .select('perfil,ativo').eq('user_id', user.id).single()
  if (roleError || !profile?.ativo || profile.perfil !== 'admin') throw new Error('Somente administradores do Checklist podem sincronizar telemetria.')
}

export async function executarSincronizacaoQuestar(dryRun: boolean) {
  await requireChecklistAdmin()
  return syncQuestarOdometer(dryRun !== false)
}
