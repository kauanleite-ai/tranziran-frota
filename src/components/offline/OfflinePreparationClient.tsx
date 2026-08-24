'use client'

import { useRouter } from 'next/navigation'
import { Database, Loader2, ShieldCheck, Smartphone } from 'lucide-react'
import { useMemo, useState } from 'react'

import { prepararSnapshotChecklistOffline } from '@/lib/actions/offline'
import { storeSnapshot } from '@/lib/offline/repository'
import { PwaInstallPanel } from '@/components/offline/PwaInstallPanel'
import { useToast } from '@/components/ui/Toast'

type Vehicle = {
  id: string
  placa: string
  codigo_frota: string | null
  tipo: string
  km_atual: number | null
}

export function OfflinePreparationClient({ vehicles }: { vehicles: Vehicle[] }) {
  const router = useRouter()
  const { success, error: toastError } = useToast()
  const [vehicleId, setVehicleId] = useState('')
  const [loading, setLoading] = useState(false)
  const selected = useMemo(
    () => vehicles.find((vehicle) => vehicle.id === vehicleId),
    [vehicleId, vehicles]
  )

  async function prepare() {
    if (!vehicleId) {
      toastError('Selecione um veículo para preparar o snapshot.')
      return
    }
    if (!navigator.onLine) {
      toastError('A preparação inicial exige conexão com a Internet.')
      return
    }

    setLoading(true)
    try {
      const snapshot = await prepararSnapshotChecklistOffline(vehicleId)
      await storeSnapshot(snapshot)

      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready
        await fetch('/offline', { cache: 'reload' })
      }

      success(
        `Snapshot de ${snapshot.payload.checklist.veiculo.placa} salvo neste dispositivo.`
      )
      router.push('/offline')
    } catch (error) {
      toastError(
        error instanceof Error
          ? error.message
          : 'Não foi possível preparar a operação offline.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4 px-4 py-4 pb-[max(24px,env(safe-area-inset-bottom))]">
      <PwaInstallPanel />

      <section className="overflow-hidden rounded-[9px] border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <div className="flex items-center gap-2 text-navy-800">
            <Database className="h-4 w-4" />
            <h2 className="text-sm font-semibold">Preparar dados operacionais</h2>
          </div>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Salva somente veículo, perfil, template, itens, evidências, pendências,
            documentos, KM e permissões necessários ao checklist.
          </p>
        </div>

        <div className="space-y-3 p-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Veículo
            </span>
            <select
              value={vehicleId}
              onChange={(event) => setVehicleId(event.target.value)}
              className="min-h-touch w-full rounded-[8px] border border-line-strong bg-white px-3 text-base"
            >
              <option value="">Selecione</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.placa}
                  {vehicle.codigo_frota ? ` · ${vehicle.codigo_frota}` : ''}
                </option>
              ))}
            </select>
          </label>

          {selected && (
            <div className="rounded-[8px] bg-surface-muted px-3 py-2 text-xs text-ink-muted">
              {selected.tipo.replaceAll('_', ' ')} · KM do servidor:{' '}
              {selected.km_atual?.toLocaleString('pt-BR') ?? 'não informado'}
            </div>
          )}

          <button
            type="button"
            onClick={prepare}
            disabled={loading || !vehicleId}
            className="flex min-h-action w-full items-center justify-center gap-2 rounded-[8px] bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Smartphone className="h-4 w-4" />
            )}
            {loading ? 'Preparando...' : 'Preparar e abrir modo offline'}
          </button>
        </div>
      </section>

      <div className="flex gap-2.5 rounded-[8px] border border-navy-100 bg-navy-50 px-3 py-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
        <p className="text-xs leading-5 text-navy-800">
          Senha, service role e segredos administrativos nunca são gravados no
          armazenamento offline.
        </p>
      </div>
    </div>
  )
}
