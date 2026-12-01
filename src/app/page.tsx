import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { mobileLanding } from '@/lib/mobile-access'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: perfil } = await supabase
    .from('usuarios_perfis')
    .select('perfil, somente_mobile')
    .eq('user_id', user.id)
    .maybeSingle()

  if (perfil?.somente_mobile) {
    redirect('/mobile')
  }
  redirect(mobileLanding(perfil?.perfil ?? null, false))
}
