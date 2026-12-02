'use client'

import Link from 'next/link'
import { useState } from 'react'
import { definirPrimeiraSenha } from './actions'

export function PrimeiraSenhaForm() {
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const [concluido, setConcluido] = useState(false)

  async function enviar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setErro('')
    const data = new FormData(event.currentTarget)
    data.set('token', new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '')
    try {
      const resultado = await definirPrimeiraSenha(data)
      if (!resultado.ok) { setErro(resultado.erro); return }
      window.history.replaceState(null, '', window.location.pathname)
      setConcluido(true)
    } catch {
      setErro('Não foi possível concluir o acesso. Solicite ajuda ao administrador.')
    } finally {
      setBusy(false)
    }
  }

  if (concluido) return <div className="space-y-4"><p role="status">Senha definida. Entre com o e-mail que recebeu o convite.</p><Link href="/login" className="inline-block rounded-lg bg-blue-700 px-4 py-2 font-medium text-white">Entrar no Checklist</Link></div>

  return (
    <form onSubmit={enviar} className="space-y-4">
      <label className="block text-sm font-medium">Nova senha<input required name="senha" type="password" autoComplete="new-password" minLength={10} maxLength={128} className="mt-1 block w-full rounded-lg border p-2.5" /></label>
      <label className="block text-sm font-medium">Confirmar senha<input required name="confirmar" type="password" autoComplete="new-password" minLength={10} maxLength={128} className="mt-1 block w-full rounded-lg border p-2.5" /></label>
      <p className="text-sm text-slate-600">Use pelo menos 10 caracteres, incluindo letras e números.</p>
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      <button disabled={busy} className="w-full rounded-lg bg-blue-700 px-4 py-2.5 font-medium text-white disabled:opacity-50">{busy ? 'Salvando…' : 'Definir senha'}</button>
    </form>
  )
}
