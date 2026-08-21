'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Loader2,
  LogOut,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/client'

export function MobileSignOutButton() {
  const router = useRouter()
  const [saindo, setSaindo] = useState(false)

  async function sair() {
    if (saindo) return

    setSaindo(true)

    try {
      const supabase = createClient()

      await supabase.auth.signOut()

      router.replace('/login')
      router.refresh()
    } finally {
      setSaindo(false)
    }
  }

  return (
    <button
      type="button"
      onClick={sair}
      disabled={saindo}
      className="flex min-h-touch w-full items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-white px-4 text-sm font-medium text-state-danger transition-colors active:bg-state-danger-bg disabled:opacity-50"
    >
      {saindo ? (
        <Loader2
          className="h-4 w-4 animate-spin"
          strokeWidth={1.75}
        />
      ) : (
        <LogOut
          className="h-4 w-4"
          strokeWidth={1.75}
        />
      )}

      {saindo ? 'Saindo...' : 'Sair do sistema'}
    </button>
  )
}