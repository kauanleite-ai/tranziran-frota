import {
  redirect,
} from 'next/navigation'

import {
  Header,
} from '@/components/layout/Header'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  carregarConfiguracaoPerfisChecklist,
} from '@/lib/actions/perfis-checklist'

import {
  PerfisChecklistCliente,
} from './PerfisChecklistCliente'


export default async function
PerfisChecklistPage() {
  const supabase =
    await createClient()


  const {
    data: {
      user,
    },
  } =
    await supabase
      .auth
      .getUser()


  if (!user) {
    redirect(
      '/login'
    )
  }


  const {
    data: perfil,
  } =
    await supabase
      .from(
        'usuarios_perfis'
      )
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
    redirect(
      '/configuracoes'
    )
  }


  const dados =
    await carregarConfiguracaoPerfisChecklist()


  return (
    <div className="flex flex-1 flex-col">

      <Header
        title="Perfis de Checklist"
        subtitle="Associação explícita entre veículo, perfil, template e operação"
      />


      <PerfisChecklistCliente
        dados={dados}
      />

    </div>
  )
}