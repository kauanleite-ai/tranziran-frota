'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MOBILE_CHECKLIST_GROUPS } from '@/lib/mobile-checklist-groups'
import { decodeMobileDraftSnapshot } from '@/lib/checklist-drafts/mobile-snapshot'
import { pendingMobileDraft, createMobileDraftSession } from '@/lib/checklist-drafts/mobile-session'
import { submitProtectedMobileDraft } from '@/lib/checklist-drafts/mobile-reconcile'
import { useEffect, useRef, useState } from 'react'
import { createLocalChecklistDraftRepository } from '@/lib/checklist-drafts/local-storage'
import { discardEditingDraft, isEditingDraft } from '@/lib/checklist-drafts/discard'
import type { ChecklistDraft, DraftList } from '@/lib/checklist-drafts/repository'
import { readChecklistAttempt } from '@/lib/checklist-submission-attempt'
import { obterDonoDaTentativa } from '@/lib/enviar-checklist-online'

type Props = { userId: string; vehicles: { id: string; placa: string }[] }

export function MobileChecklistDrafts({ userId, vehicles }: Props) {
  const router = useRouter()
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
      const list = await repository.list(userId)
      if (list.corruptedKeys.length || list.drafts.some(draft => draft.payload.phase !== 'editing')) throw new Error('Há um registro protegido. Verifique antes de descartar.')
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

  async function reconcile(draft: ChecklistDraft) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMessage('')
    try {
      if (await obterDonoDaTentativa() !== userId) throw new Error('Sessão alterada. Entre novamente.')
      const repository = createLocalChecklistDraftRepository(window.localStorage)
      const current = await repository.get(userId, draft.id)
      if (!current || current.revision !== draft.revision || !vehicles.some(vehicle => vehicle.id === current.payload.vehicleId)) throw new Error('Registro alterado ou fora do acesso atual.')
      const session = createMobileDraftSession(() => repository, current)
      const response = await submitProtectedMobileDraft(current)
      if (response.ok) {
        try { await session.confirmed() }
        catch { setMessage('Checklist confirmado. O registro local pode ser verificado novamente sem duplicação.') }
        router.push(`/mobile/checklists/finalizado/${response.data.checklistId}`)
      } else if (response.rolledBack) {
        await session.rolledBack()
        setResult(await repository.list(userId))
        setMessage('Envio revertido. Continue o rascunho e refaça as evidências fotográficas.')
      } else setMessage(response.error)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível verificar a tentativa. Registro preservado.')
    } finally { busyRef.current = false; setBusy(false) }
  }

  function resumeHref(draft: ChecklistDraft) {
    try {
      const snapshot = decodeMobileDraftSnapshot(draft.payload)
      const group = MOBILE_CHECKLIST_GROUPS.find(item => (item.profileCodes as readonly string[]).includes(snapshot.profileCode))
      const params = new URLSearchParams({ perfil: snapshot.profileCode, rascunho: draft.id })
      if (group) params.set('grupo', group.id)
      return `/mobile/checklists/novo?${params}`
    } catch { return null }
  }

  const pending = (result?.drafts ?? []).filter(draft => {
    if (!vehicles.some(vehicle => vehicle.id === draft.payload.vehicleId)) return false
    try { pendingMobileDraft(draft); return true } catch { return false }
  })
  const visible = (result?.drafts ?? []).filter(draft => isEditingDraft(draft) && !!resumeHref(draft) && vehicles.some(vehicle => vehicle.id === draft.payload.vehicleId))
  const protectedCount = (result?.drafts.length ?? 0) - visible.length - pending.length + (result?.corruptedKeys.length ?? 0)
  if (!visible.length && !pending.length && !protectedCount && !message) return null

  return (
    <section className="space-y-3 rounded-[9px] border border-line bg-white p-4" aria-label="Rascunhos neste dispositivo">
      <h2 className="text-sm font-semibold text-ink">Rascunhos neste dispositivo</h2>
      {message && <div role="alert" className="text-sm text-state-danger">{message}<button type="button" className="ml-2 min-h-11 underline" disabled={busy} onClick={() => { setConfirm(null); setReload(value => value + 1) }}>Atualizar</button></div>}
      {protectedCount > 0 && <p role="status" className="text-xs text-ink-muted">Há registros protegidos, inválidos ou fora do acesso atual. Eles não serão removidos por esta tela.</p>}
      {pending.map(draft => (
        <div key={draft.id} className="space-y-2 rounded-[8px] border border-line p-3">
          <p className="text-sm font-semibold text-ink">{vehicles.find(vehicle => vehicle.id === draft.payload.vehicleId)?.placa} · Envio sem confirmação</p>
          <p className="text-xs text-ink-muted">A mesma tentativa será verificada, sem criar outro checklist.</p>
          <button type="button" disabled={busy} className="min-h-11 rounded-md bg-navy-800 px-3 text-sm font-semibold text-white" onClick={() => void reconcile(draft)}>{busy ? 'Verificando…' : 'Verificar envio'}</button>
        </div>
      ))}
      {visible.map(draft => (
        <div key={draft.id} className="space-y-2 rounded-[8px] border border-line p-3">
          <div className="text-sm font-semibold text-ink">{vehicles.find(vehicle => vehicle.id === draft.payload.vehicleId)?.placa}</div>
          <p className="text-xs text-ink-muted">Em edição · {new Date(draft.updatedAt).toLocaleString('pt-BR')}</p>
          {resumeHref(draft) && !busy && <Link href={resumeHref(draft)!} className="inline-flex min-h-11 items-center rounded-md bg-navy-800 px-3 text-sm font-semibold text-white">Continuar checklist</Link>}
          <button type="button" disabled={busy || pending.length > 0} className="min-h-11 rounded-md px-3 text-sm font-semibold text-state-danger" onClick={() => { setConfirm(draft); setMessage('') }}>Descartar</button>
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
