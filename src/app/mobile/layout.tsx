import {
  redirect,
} from 'next/navigation'

import {
  createClient,
} from '@/lib/supabase/server'
import { OfflineStatusBar } from '@/components/offline/OfflineStatusBar'
import { MobileNavigationProvider } from '@/components/system/mobile/MobileNavigationContext'
import { carregarAcessoERP } from '@/lib/auth/entrada-erp'


export default async function MobileLayout({
  children,
}: {
  children:
    React.ReactNode
}) {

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
    redirect('/login')
  }

  const { data: profile } = await supabase.from('usuarios_perfis').select('perfil').eq('user_id', user.id).eq('ativo', true).maybeSingle()
  const { codigos } = profile ? await carregarAcessoERP(supabase, user.id, profile.perfil) : { codigos: [] }


  return (
    <div
      className="
        min-h-[100dvh]
        bg-surface-muted
        text-ink
      "
    >

      <main
        className="
          mx-auto
          min-h-[100dvh]
          w-full
          max-w-[480px]
          bg-surface-muted
        "
      >
        <OfflineStatusBar compact />
        <MobileNavigationProvider allowedCodes={codigos}>{children}</MobileNavigationProvider>
      </main>

    </div>
  )
}
