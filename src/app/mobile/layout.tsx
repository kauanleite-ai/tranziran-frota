import {
  redirect,
} from 'next/navigation'

import {
  createClient,
} from '@/lib/supabase/server'
import { OfflineStatusBar } from '@/components/offline/OfflineStatusBar'
import { MobileNavigationProvider } from '@/components/system/mobile/MobileNavigationContext'
import { authorizedMobileModules, type MobileGrant, type MobileModule } from '@/lib/mobile-access'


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

  const { data: profile } = await supabase.from('usuarios_perfis').select('somente_mobile').eq('user_id', user.id).maybeSingle()
  let allowedCodes: string[] | null = null
  if (profile?.somente_mobile) {
    const [modules, grants] = await Promise.all([
      supabase.from('modulos').select('id, codigo, nome, ativo, possui_mobile, rota_mobile').eq('ativo', true).eq('possui_mobile', true),
      supabase.from('usuario_modulos').select('modulo_id, ativo, pode_visualizar').eq('user_id', user.id).eq('ativo', true).eq('pode_visualizar', true),
    ])
    allowedCodes = modules.error || grants.error ? [] : authorizedMobileModules((modules.data ?? []) as MobileModule[], (grants.data ?? []) as MobileGrant[]).map((module) => module.codigo)
  }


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
        <MobileNavigationProvider allowedCodes={allowedCodes}>{children}</MobileNavigationProvider>
      </main>

    </div>
  )
}
