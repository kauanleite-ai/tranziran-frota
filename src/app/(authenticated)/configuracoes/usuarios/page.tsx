import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { createClient } from '@/lib/supabase/server'
import { listarUsuariosAcessos } from '@/lib/actions/usuarios-acessos'
import { UsuariosAcessosCliente } from './UsuariosAcessosCliente'

export default async function UsuariosAcessosPage() {
  const supabase =
    await createClient()

  const {
    data: { user },
  } =
    await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const {
    data: perfil,
  } = await supabase
    .from('usuarios_perfis')
    .select(
      'perfil, ativo'
    )
    .eq(
      'user_id',
      user.id
    )
    .maybeSingle()

  if (
    !perfil ||
    perfil.ativo === false ||
    perfil.perfil !== 'admin'
  ) {
    redirect('/configuracoes')
  }

  const dados =
    await listarUsuariosAcessos()

  return (
    <div className="flex flex-1 flex-col">
      <Header
        title="Usuários e Acessos"
        subtitle="Controle de acesso por usuário, módulo e ação"
      />

      <UsuariosAcessosCliente
        dados={dados}
      />
    </div>
  )
}