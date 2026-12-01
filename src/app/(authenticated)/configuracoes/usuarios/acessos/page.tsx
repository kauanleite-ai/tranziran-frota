import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { createClient } from '@/lib/supabase/server'
import { listarUsuariosAcessos } from '@/lib/actions/usuarios-acessos'
import { UsuariosAcessosCliente } from '../UsuariosAcessosCliente'

export default async function EditarAcessosPage() {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await client.from('usuarios_perfis').select('perfil, ativo').eq('user_id', user.id).single()
  if (!profile?.ativo || profile.perfil !== 'admin') redirect('/configuracoes/usuarios')
  const dados = await listarUsuariosAcessos()
  return <div className="flex flex-1 flex-col"><Header title="Editar acessos" subtitle="Administração de contas existentes" /><UsuariosAcessosCliente dados={dados} editorOnly /></div>
}
