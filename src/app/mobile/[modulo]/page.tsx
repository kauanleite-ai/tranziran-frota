import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { authorizedMobileModules, type MobileGrant, type MobileModule } from '@/lib/mobile-access'

export default async function MobileModulePage({ params }: { params: Promise<{ modulo: string }> }) {
  const { modulo } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const [modules, grants] = await Promise.all([
    supabase.from('modulos').select('id, codigo, nome, ativo, possui_mobile, rota_mobile').eq('ativo', true).eq('possui_mobile', true),
    supabase.from('usuario_modulos').select('modulo_id, ativo, pode_visualizar').eq('user_id', user.id).eq('ativo', true).eq('pode_visualizar', true),
  ])
  if (modules.error || grants.error) notFound()
  const allowed = authorizedMobileModules((modules.data ?? []) as MobileModule[], (grants.data ?? []) as MobileGrant[])
  const selected = allowed.find((item) => item.rota_mobile === `/mobile/${modulo}`)
  if (!selected) notFound()
  return <div className="space-y-5 p-5"><Link href="/mobile" className="text-sm text-blue-700">← Módulos</Link><h1 className="text-2xl font-semibold">{selected.nome}</h1><p className="rounded-xl border bg-white p-4 text-sm">Este módulo ainda não possui fluxo operacional mobile nesta versão.</p><Link href="/mobile/configuracoes/usuarios" className="block rounded-xl border bg-white p-4 text-sm font-medium">Configurações → Usuários</Link></div>
}
