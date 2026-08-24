import {
  redirect,
} from 'next/navigation'

import {
  createClient,
} from '@/lib/supabase/server'
import { OfflineStatusBar } from '@/components/offline/OfflineStatusBar'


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
        {children}
      </main>

    </div>
  )
}
