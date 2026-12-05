'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { getBrowserChecklistDraftRepository } from '@/lib/checklist-drafts/indexed-db'
import type { DraftPhoto } from '@/lib/checklist-drafts/photo-queue'

const Context = createContext<{
  userId: string; draftId: string; photos: DraftPhoto[]; busy: boolean; ready: boolean;
  refresh(): Promise<void>; begin(): boolean; end(): void;
  registerFlush(flush: () => Promise<void>): () => void; flush(): Promise<void>;
} | null>(null)

export function useDraftPhotoScope() { return useContext(Context) }

export function MobileDraftPhotoScope({ userId, draftId, children }: { userId: string; draftId: string; children: ReactNode }) {
  const [photos, setPhotos] = useState<DraftPhoto[]>([])
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const snapshotFlush = useRef<(() => Promise<void>) | null>(null)
  const generation = useRef(0)
  const refresh = useCallback(() => {
    const current = ++generation.current
    return Promise.resolve().then(() => getBrowserChecklistDraftRepository().listPhotos(userId, draftId)).then(list => {
      if (current !== generation.current) return
      setPhotos(list); setError(''); setReady(true)
    }, (err: unknown) => {
      if (current !== generation.current) return
      setError(err instanceof Error ? err.message : 'Falha ao consultar fotos locais.'); setReady(false)
    })
  }, [userId, draftId])
  // Invalida todas as consultas pendentes, inclusive as iniciadas apos a montagem.
  const invalidateRefresh = useCallback(() => { generation.current += 1 }, [])
  useEffect(() => {
    void refresh()
    window.addEventListener('focus', refresh)
    return () => {
      invalidateRefresh()
      window.removeEventListener('focus', refresh)
    }
  }, [refresh, invalidateRefresh])
  const registerFlush = useCallback((flush: () => Promise<void>) => {
    snapshotFlush.current = flush
    return () => { if (snapshotFlush.current === flush) snapshotFlush.current = null }
  }, [])
  const flush = useCallback(async () => {
    if (!snapshotFlush.current) throw new Error('O formulário ainda não está pronto para salvar fotos.')
    await snapshotFlush.current()
  }, [])
  const begin = useCallback(() => {
    if (locked.current) return false
    locked.current = true; setBusy(true); return true
  }, [])
  const end = useCallback(() => { locked.current = false; setBusy(false) }, [])
  async function discard(photo: DraftPhoto) {
    if (!window.confirm(`Descartar a cópia local de ${photo.name}? Uma foto já enviada não será excluída do servidor.`) || !begin()) return
    try {
      await getBrowserChecklistDraftRepository().discardPhoto(userId, draftId, photo.id)
      await refresh()
    } catch (err) { setError(err instanceof Error ? err.message : 'Falha ao descartar foto.'); setReady(false) }
    finally { end() }
  }
  return (
    <Context.Provider value={{ userId, draftId, photos, busy, ready, refresh, begin, end, registerFlush, flush }}>
      {(error || photos.length > 0) && (
        <section className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-slate-800" aria-live="polite">
          <p className="font-semibold">{error ? 'Atenção às fotos locais' : `${photos.length} foto(s) aguardando confirmação`}</p>
          {error ? <p>{error}</p> : <p>Abra o item indicado e toque em Recuperar fotos. As fotos são mantidas no dispositivo até o vínculo ser salvo.</p>}
          {photos.map(photo => <div key={photo.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 pt-2">
            <span>{photo.slot.label} · {photo.name} ({photo.uploaded ? 'aguarda vínculo' : 'aguarda envio'})</span>
            <button type="button" disabled={busy || !ready} onClick={() => void discard(photo)} className="min-h-11 rounded border border-amber-300 px-3">Descartar cópia local</button>
          </div>)}
          <button type="button" onClick={() => void refresh()} className="min-h-11 underline">Atualizar fotos locais</button>
        </section>
      )}
      {children}
    </Context.Provider>
  )
}
