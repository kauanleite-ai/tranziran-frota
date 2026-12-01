'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export function TrocarContaButton() {
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function trocarConta() {
    setCarregando(true)
    setErro(null)

    try {
      // Encerra apenas esta sessao. Nao derruba acessos ativos do ERP em outros dispositivos.
      const { error } = await createClient().auth.signOut({ scope: 'local' })
      if (error) console.warn('[trz-frota] Revogacao remota da sessao:', error.message)
      window.location.replace('/login')
    } catch {
      setErro('Nao foi possivel encerrar esta sessao. Abra uma janela anonima e acesse /login.')
      setCarregando(false)
    }
  }

  return (
    <div className="mt-5">
      <button
        type="button"
        disabled={carregando}
        onClick={trocarConta}
        className="inline-flex rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:cursor-wait disabled:opacity-60"
      >
        {carregando ? 'Saindo...' : 'Trocar de conta'}
      </button>
      {erro && <p className="mt-2 text-sm text-red-700" role="alert">{erro}</p>}
    </div>
  )
}
