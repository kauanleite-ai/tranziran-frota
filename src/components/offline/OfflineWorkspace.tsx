'use client'

import Link from 'next/link'
import { Database, Loader2, Play, RefreshCw, Truck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { OfflineStatusBar } from '@/components/offline/OfflineStatusBar'
import { getOfflineDatabase } from '@/lib/offline/database'
import {
  createChecklistDraft,
  listSnapshots,
  OFFLINE_CHANGE_EVENT,
} from '@/lib/offline/repository'
import { triggerOfflineSync } from '@/lib/offline/sync-runtime'
import {
  SYNC_STATUS,
  SYNC_STATUS_LABEL,
  type OfflineChecklist,
  type OfflineOperation,
  type OfflineSnapshot,
} from '@/lib/offline/types'
import { OfflineChecklistFlow } from '@/components/offline/OfflineChecklistFlow'
import { useToast } from '@/components/ui/Toast'

export function OfflineWorkspace() {
  const { error: toastError } = useToast()
  const [loading, setLoading] = useState(true)
  const [snapshots, setSnapshots] = useState<OfflineSnapshot[]>([])
  const [checklists, setChecklists] = useState<OfflineChecklist[]>([])
  const [operations, setOperations] = useState<OfflineOperation[]>([])
  const [syncing, setSyncing] = useState(false)
  const [online, setOnline] = useState(true)
  const [selectedSnapshotId, setSelectedSnapshotId] = useState('')
  const [driverId, setDriverId] = useState('')
  const [km, setKm] = useState('')
  const [active, setActive] = useState<{
    checklist: OfflineChecklist
    snapshot: OfflineSnapshot
  } | null>(null)

  const refresh = useCallback(async () => {
    const database = getOfflineDatabase()
    const [storedSnapshots, storedChecklists, storedOperations] = await Promise.all([
      listSnapshots(database),
      database.checklists.orderBy('updatedAt').reverse().toArray(),
      database.operations.orderBy('updatedAt').reverse().toArray(),
    ])
    setSnapshots(storedSnapshots)
    const userIds = new Set(storedSnapshots.map((snapshot) => snapshot.userId))
    setChecklists(
      storedChecklists.filter((checklist) => userIds.has(checklist.userId))
    )
    setOperations(
      storedOperations.filter((operation) => userIds.has(operation.userId))
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => {
      setOnline(navigator.onLine)
      void refresh()
    }, 0)
    const updateOnline = () => setOnline(navigator.onLine)
    window.addEventListener(OFFLINE_CHANGE_EVENT, refresh)
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.clearTimeout(initialRefresh)
      window.removeEventListener(OFFLINE_CHANGE_EVENT, refresh)
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [refresh])

  async function retry() {
    setSyncing(true)
    try {
      await triggerOfflineSync({ force: true })
      await refresh()
    } finally {
      setSyncing(false)
    }
  }

  async function start(snapshot: OfflineSnapshot) {
    const noOdometer = snapshot.profileCode === 'carreta_p4'
    const parsedKm = noOdometer ? null : Number(km)

    if (
      !noOdometer &&
      (!km || parsedKm === null || !Number.isFinite(parsedKm) || parsedKm < 0)
    ) {
      toastError('Informe o KM atual antes de iniciar.')
      return
    }
    if (
      !noOdometer &&
      snapshot.payload.checklist.veiculo.km_atual !== null &&
      parsedKm !== null &&
      parsedKm < snapshot.payload.checklist.veiculo.km_atual
    ) {
      toastError('O KM não pode ser menor que o baseline do snapshot.')
      return
    }

    const checklist = await createChecklistDraft({
      snapshot,
      driverId: driverId || undefined,
      km: parsedKm,
    })
    await refresh()
    setActive({ checklist, snapshot })
  }

  if (active) {
    return (
      <OfflineChecklistFlow
        initialChecklist={active.checklist}
        snapshot={active.snapshot}
        onClose={() => {
          setActive(null)
          void refresh()
        }}
      />
    )
  }

  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-[480px] bg-surface-muted text-ink">
      <OfflineStatusBar />
      <header className="border-b border-line bg-white px-4 pb-4 pt-[max(14px,env(safe-area-inset-top))]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-brand-red">
          Tranziran Frota
        </p>
        <h1 className="mt-1 text-lg font-semibold">Operação offline</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Dados salvos neste dispositivo. O Supabase continua sendo a fonte oficial.
        </p>
      </header>

      <main className="space-y-4 px-4 py-4 pb-[max(28px,env(safe-area-inset-bottom))]">
        {loading ? (
          <div className="grid min-h-48 place-items-center">
            <Loader2 className="h-5 w-5 animate-spin text-ink-muted" />
          </div>
        ) : snapshots.length === 0 ? (
          <section className="rounded-[9px] border border-amber-200 bg-white p-5 text-center">
            <Database className="mx-auto h-7 w-7 text-amber-700" />
            <h2 className="mt-3 text-sm font-semibold">Nenhum snapshot disponível</h2>
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              Conecte-se, entre no sistema e prepare ao menos um veículo antes de
              operar sem Internet.
            </p>
            <Link
              href="/mobile/offline"
              className="mt-4 inline-flex min-h-11 items-center rounded-[8px] bg-navy-900 px-4 text-sm font-semibold text-white"
            >
              Preparar online
            </Link>
          </section>
        ) : (
          <>
            <section className="overflow-hidden rounded-[9px] border border-line bg-white">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold">Veículos preparados</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {snapshots.length} snapshot(s) disponível(is)
                </p>
              </div>
              <div className="divide-y divide-line-soft">
                {snapshots.map((snapshot) => (
                  <button
                    type="button"
                    key={snapshot.id}
                    onClick={() => {
                      setSelectedSnapshotId(snapshot.id)
                      setKm(
                        snapshot.payload.checklist.veiculo.km_atual?.toString() ?? ''
                      )
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left ${
                      selectedSnapshotId === snapshot.id ? 'bg-navy-50' : ''
                    }`}
                  >
                    <div className="grid h-9 w-9 place-items-center rounded-[7px] bg-navy-50 text-navy-800">
                      <Truck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">
                        {snapshot.payload.checklist.veiculo.placa}
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {snapshot.payload.checklist.perfil.nome} · atualizado{' '}
                        {new Date(snapshot.syncedAt).toLocaleString('pt-BR')}
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold text-state-ok">
                      PRONTO
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {selectedSnapshotId && (() => {
              const snapshot = snapshots.find(
                (item) => item.id === selectedSnapshotId
              )
              if (!snapshot) return null
              const draft = checklists.find(
                (checklist) =>
                  checklist.vehicleId === snapshot.vehicleId &&
                  checklist.status === SYNC_STATUS.LOCAL_DRAFT
              )

              return (
                <section className="space-y-3 rounded-[9px] border border-line bg-white p-4">
                  <div>
                    <h2 className="text-sm font-semibold">
                      {draft ? 'Continuar checklist salvo' : 'Iniciar checklist offline'}
                    </h2>
                    <p className="mt-1 text-xs text-ink-muted">
                      {snapshot.payload.checklist.contexto.contexto_nome} ·{' '}
                      {snapshot.payload.checklist.natureza}
                    </p>
                  </div>

                  {!draft && (
                    <>
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold">Motorista</span>
                        <select
                          value={driverId}
                          onChange={(event) => setDriverId(event.target.value)}
                          className="min-h-11 w-full rounded-[8px] border border-line-strong bg-white px-3 text-base"
                        >
                          <option value="">Sem motorista informado</option>
                          {snapshot.payload.drivers.map((driver) => (
                            <option key={driver.id} value={driver.id}>
                              {driver.nome} · {driver.matricula}
                            </option>
                          ))}
                        </select>
                      </label>

                      {snapshot.profileCode !== 'carreta_p4' && (
                        <label className="block">
                          <span className="mb-1 block text-xs font-semibold">KM atual</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={snapshot.payload.checklist.veiculo.km_atual ?? 0}
                            value={km}
                            onChange={(event) => setKm(event.target.value)}
                            className="min-h-11 w-full rounded-[8px] border border-line-strong px-3 text-lg font-semibold"
                          />
                        </label>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (draft) setActive({ checklist: draft, snapshot })
                      else void start(snapshot)
                    }}
                    className="flex min-h-action w-full items-center justify-center gap-2 rounded-[8px] bg-navy-900 text-sm font-semibold text-white"
                  >
                    <Play className="h-4 w-4" />
                    {draft ? 'Continuar do ponto salvo' : 'Iniciar neste dispositivo'}
                  </button>
                </section>
              )
            })()}
          </>
        )}

        {checklists.length > 0 && (
          <section className="overflow-hidden rounded-[9px] border border-line bg-white">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold">Sincronização</h2>
              <button
                type="button"
                onClick={retry}
                disabled={syncing || !online}
                className="flex min-h-9 items-center gap-1.5 rounded-[7px] border border-line px-3 text-xs font-semibold disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Tentar novamente
              </button>
            </div>
            <div className="divide-y divide-line-soft">
              {checklists.map((checklist) => (
                (() => {
                  const operation = operations.find(
                    (item) => item.checklistId === checklist.id
                  )
                  return (
                <button
                  type="button"
                  key={checklist.id}
                  onClick={() => {
                    const snapshot = snapshots.find(
                      (item) => item.id === checklist.snapshotId
                    )
                    if (snapshot) setActive({ checklist, snapshot })
                  }}
                  className="w-full px-4 py-3 text-left"
                >
                  <p className="text-xs font-semibold">
                    {snapshots.find((item) => item.id === checklist.snapshotId)?.payload
                      .checklist.veiculo.placa ?? checklist.vehicleId}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {SYNC_STATUS_LABEL[checklist.status]}
                    {checklist.status === SYNC_STATUS.SYNCED && checklist.syncedAt
                      ? ` · ${new Date(checklist.syncedAt).toLocaleString('pt-BR')}`
                      : ''}
                  </p>
                  {operation?.lastAttemptAt && (
                    <p className="mt-1 text-[10px] text-ink-faint">
                      Última tentativa:{' '}
                      {new Date(operation.lastAttemptAt).toLocaleString('pt-BR')}
                    </p>
                  )}
                  {operation?.errorMessage && (
                    <p className="mt-1 break-words text-[10px] leading-4 text-state-danger">
                      {operation.errorKind}: {operation.errorMessage}
                    </p>
                  )}
                </button>
                  )
                })()
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
