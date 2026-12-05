'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createLocalChecklistDraftRepository } from '@/lib/checklist-drafts/local-storage'
import type { FinalizarChecklistInput } from '@/lib/actions/checklists'
import { CorruptedChecklistAttemptError, readChecklistAttempt } from '@/lib/checklist-submission-attempt'
import { enviarChecklistOnline, obterDonoDaTentativa } from '@/lib/enviar-checklist-online'

export function ChecklistSubmissionRecovery({ mobile = false }: { mobile?: boolean }) {
  const router = useRouter()
  const [attempt, setAttempt] = useState<FinalizarChecklistInput | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void obterDonoDaTentativa().then(actor => {
      if (active) setAttempt(readChecklistAttempt(window.sessionStorage, actor))
    }).catch((error: unknown) => {
      if (!active) return
      setMessage(error instanceof CorruptedChecklistAttemptError
        ? error.message
        : 'Não foi possível verificar a tentativa anterior. Confira a sessão e o armazenamento do navegador antes de enviar outro checklist.')
    })
    return () => { active = false }
  }, [])

  if (!attempt && !message) return null

  async function resume() {
    if (!attempt || busy) return
    setBusy(true)
    setMessage('')
    try {
      const owner = await obterDonoDaTentativa()
      if (attempt.checklist_id) {
        const draft = await createLocalChecklistDraftRepository(window.localStorage).get(owner, attempt.checklist_id)
        if (draft?.payload.phase === 'submitting') {
          router.push('/mobile/checklists')
          return
        }
      }
      const result = await enviarChecklistOnline(attempt)
      if (!result.ok) {
        if (result.rolledBack) setAttempt(null)
        setMessage(result.error)
        return
      }
      const id = result.data.checklistId
      router.replace(mobile ? `/mobile/checklists/finalizado/${id}` : `/checklists/${id}`)
    } catch {
      setMessage('O servidor ainda não confirmou a tentativa. Tente retomar quando a conexão voltar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section role="status" className="mx-4 my-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-slate-900">
      {attempt && (
        <>
          <p>Há um checklist enviado sem confirmação neste dispositivo.</p>
          <button type="button" disabled={busy} onClick={resume} className="mt-2 rounded bg-navy-800 px-3 py-2 font-semibold text-white disabled:opacity-60">
            {busy ? 'Verificando envio…' : 'Retomar envio anterior'}
          </button>
        </>
      )}
      {message && <p className="mt-2" role="alert">{message}</p>}
    </section>
  )
}
