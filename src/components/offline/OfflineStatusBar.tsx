'use client'

import Link from 'next/link'
import { Cloud, CloudOff, Loader2, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { getOfflineDatabase } from '@/lib/offline/database'
import { OFFLINE_CHANGE_EVENT } from '@/lib/offline/repository'
import { SYNC_STATUS } from '@/lib/offline/types'

export function OfflineStatusBar({ compact = false }: { compact?: boolean }) {
  const [online, setOnline] = useState(true)
  const [pending, setPending] = useState(0)
  const [syncing, setSyncing] = useState(false)

  const refresh = useCallback(async () => {
    setOnline(navigator.onLine)
    try {
      const operations = await getOfflineDatabase().operations.toArray()
      setPending(
        operations.filter(
          (operation) =>
            operation.status !== SYNC_STATUS.SYNCED &&
            operation.status !== SYNC_STATUS.LOCAL_DRAFT
        ).length
      )
      setSyncing(
        operations.some((operation) => operation.status === SYNC_STATUS.SYNCING)
      )
    } catch {
      setPending(0)
      setSyncing(false)
    }
  }, [])

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refresh(), 0)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener(OFFLINE_CHANGE_EVENT, refresh)
    return () => {
      window.clearTimeout(initialRefresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      window.removeEventListener(OFFLINE_CHANGE_EVENT, refresh)
    }
  }, [refresh])

  return (
    <Link
      href="/offline"
      className={`flex items-center justify-center gap-2 border-b px-3 text-[11px] font-semibold ${
        compact ? 'min-h-8' : 'min-h-9'
      } ${
        online
          ? 'border-emerald-100 bg-emerald-50 text-emerald-800'
          : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
    >
      {syncing ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : online ? (
        <Cloud className="h-3.5 w-3.5" />
      ) : (
        <CloudOff className="h-3.5 w-3.5" />
      )}

      <span>{syncing ? 'SINCRONIZANDO' : online ? 'ONLINE' : 'OFFLINE'}</span>

      {pending > 0 && (
        <span className="rounded-full bg-white/80 px-2 py-0.5">
          {pending} PENDENTE{pending === 1 ? '' : 'S'}
        </span>
      )}

      {!compact && <RefreshCw className="ml-1 h-3 w-3 opacity-60" />}
    </Link>
  )
}
