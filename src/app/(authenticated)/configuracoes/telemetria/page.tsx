import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { createClient } from '@/lib/supabase/server'
import { TelemetriaQuestarPainel } from '@/components/telemetria/TelemetriaQuestarPainel'

export default async function TelemetriaPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('usuarios_perfis').select('perfil,ativo').eq('user_id', user.id).single()
  if (!profile?.ativo || profile.perfil !== 'admin') redirect('/dashboard')
  return <div className="flex flex-1 flex-col">
    <Header title="Telemetria / Questar" subtitle="Odômetro automático e sincronização controlada" />
    <TelemetriaQuestarPainel />
  </div>
}
