'use client'

import { useEffect, useState } from 'react'
import { triggerOfflineSync } from '@/lib/offline/sync-runtime'
import { getOfflineDatabase } from '@/lib/offline/database'
import { SYNC_STATUS } from '@/lib/offline/types'

export const PWA_UPDATE_EVENT = 'trz:pwa-update-available'

export function PwaRuntime() {
  const [waitingWorker, setWaitingWorker] =
    useState<ServiceWorker | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [hasDraft, setHasDraft] = useState(false)

  async function announceUpdate(worker: ServiceWorker) {
    setWaitingWorker(worker)
    setUpdateAvailable(true)
    try {
      const drafts = await getOfflineDatabase().checklists
        .where('status')
        .equals(SYNC_STATUS.LOCAL_DRAFT)
        .count()
      setHasDraft(drafts > 0)
    } catch {
      setHasDraft(false)
    }
    window.dispatchEvent(new CustomEvent(PWA_UPDATE_EVENT))
  }

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    let disposed = false

    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(
      (registration) => {
        if (disposed) return

        if (registration.waiting) {
          void announceUpdate(registration.waiting)
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing
          if (!installing) return

          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              void announceUpdate(installing)
            }
          })
        })
      },
      () => {
        // A aplicação continua online mesmo se o navegador recusar o SW.
      }
    )

    return () => {
      disposed = true
    }
  }, [])

  useEffect(() => {
    function applyUpdate() {
      waitingWorker?.postMessage({ type: 'SKIP_WAITING' })
      setUpdateAvailable(false)
      setWaitingWorker(null)
    }

    window.addEventListener('trz:pwa-apply-update', applyUpdate)
    return () => window.removeEventListener('trz:pwa-apply-update', applyUpdate)
  }, [waitingWorker])

  useEffect(() => {
    const synchronize = () => {
      if (navigator.onLine) void triggerOfflineSync()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') synchronize()
    }

    synchronize()
    window.addEventListener('online', synchronize)
    window.addEventListener('pageshow', synchronize)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      window.removeEventListener('online', synchronize)
      window.removeEventListener('pageshow', synchronize)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  if (!updateAvailable) return null

  return (
    <div className="fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-[100] mx-auto max-w-[440px] rounded-[8px] border border-navy-100 bg-white p-3 shadow-overlay">
      <p className="text-xs font-semibold text-ink">Nova versão disponível</p>
      <p className="mt-1 text-[11px] leading-4 text-ink-muted">
        {hasDraft
          ? 'O trabalho local já está salvo. A atualização não recarrega esta tela.'
          : 'A nova versão pode ser ativada em segundo plano, sem reload automático.'}
      </p>
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setUpdateAvailable(false)}
          className="min-h-9 rounded-[7px] px-3 text-xs font-semibold text-ink-muted"
        >
          Depois
        </button>
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(new CustomEvent('trz:pwa-apply-update'))
          }
          className="min-h-9 rounded-[7px] bg-navy-900 px-3 text-xs font-semibold text-white"
        >
          Ativar atualização
        </button>
      </div>
    </div>
  )
}
