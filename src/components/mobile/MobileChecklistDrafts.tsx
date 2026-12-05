'use client'

import { useEffect, useRef, useState } from 'react'
import { createLocalChecklistDraftRepository } from '@/lib/checklist-drafts/local-storage'
import { discardEditingDraft, isEditingDraft } from '@/lib/checklist-drafts/discard'
import type { ChecklistDraft, DraftList } from '@/lib/checklist-drafts/repository'
import { readChecklistAttempt } from '@/lib/checklist-submission-attempt'
import { obterDonoDaTentativa } from '@/lib/enviar-checklist-online'

type Props = { userId: string; vehicles: { id: string; placa: string }[] }

export function MobileChecklistDrafts({ userId, vehicles }: Props) {
  const [result, setResult] = useState<DraftList | null>(null)
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState<ChecklistDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        if (await obterDonoDaTentativa() !== userId) throw new Error('Sessão alterada. Entre novamente.')
        const list = await createLocalChecklistDraftRepository(window.localStorage).list(userId)
        if (active) { setResult(list); setMessage('') }
      } catch {
        if (active) { setResult(null); setMessage('Não foi possível consultar os rascunhos neste dispositivo. Nenhum registro foi removido.') }
      }
    }
    void load()
    const refresh = () => { void load() }
    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)
    return () => { active = false; window.removeEventListener('storage', refresh); window.removeEventListener('focus', refresh) }
  }, [userId, reload])

  async function discard() {
    if (!confirm || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMessage('')
    try {
      if (await obterDonoDaTentativa() !== userId) throw new Error('Sessão alterada. Entre novamente.')
      const repository = createLocalChecklistDraftRepository(window.localStorage)
      await discardEditingDraft(repository, userId, confirm, () => !!readChecklistAttempt(window.sessionStorage, userId))
      setResult(previous => previous && { ...previous, drafts: previous.drafts.filter(draft => draft.id !== confirm.id) })
      setConfirm(null)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível descartar o rascunho.')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const visible = (result?.drafts ?? []).filter(draft => isEditingDraft(draft) && vehicles.some(vehicle => vehicle.id === draft.payload.vehicleId))
  const protectedCount = (result?.drafts.length ?? 0) - visible.length + (result?.corruptedKeys.length ?? 0)
  if (!visible.length && !protectedCount && !message) return null

  return (
    <section className="space-y-3 rounded-[9px] border border-line bg-white p-4" aria-label="Rascunhos neste dispositivo">
      <h2 className="text-sm font-semibold text-ink">Rascunhos neste dispositivo</h2>
      {message && <div role="alert" className="text-sm text-state-danger">{message}<button type="button" className="ml-2 min-h-11 underline" disabled={busy} onClick={() => { setConfirm(null); setReload(value => value + 1) }}>Atualizar</button></div>}
      {protectedCount > 0 && <p role="status" className="text-xs text-ink-muted">Há registros protegidos, inválidos ou fora do acesso atual. Eles não serão removidos por esta tela.</p>}
      {visible.map(draft => (
        <div key={draft.id} className="space-y-2 rounded-[8px] border border-line p-3">
          <div className="text-sm font-semibold text-ink">{vehicles.find(vehicle => vehicle.id === draft.payload.vehicleId)?.placa}</div>
          <p className="text-xs text-ink-muted">Em edição · {new Date(draft.updatedAt).toLocaleString('pt-BR')}</p>
          <button type="button" disabled={busy} className="min-h-11 rounded-md px-3 text-sm font-semibold text-state-danger" onClick={() => { setConfirm(draft); setMessage('') }}>Descartar</button>
          {confirm?.id === draft.id && (
            <div className="space-y-2 border-t border-line pt-2">
              <p className="text-sm text-ink">Descartar o preenchimento local? Os dados já registrados no servidor não serão excluídos.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="min-h-11 rounded-md border border-line px-3 text-sm" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</button>
                <button type="button" className="min-h-11 rounded-md border border-state-danger px-3 text-sm font-semibold text-state-danger" disabled={busy} onClick={() => void discard()}>{busy ? 'Descartando…' : 'Confirmar descarte'}</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
