'use client'

import { CarFront, Plus, Trash2 } from 'lucide-react'

import { OfflinePhotoInput } from '@/components/offline/OfflinePhotoInput'
import {
  TIPOS_AVARIA_VISUAL,
  ZONAS_AVARIA_VISUAL,
} from '@/lib/checklist-avarias'
import type {
  OfflineAvariasState,
  OfflineChecklist,
  OfflinePhoto,
} from '@/lib/offline/types'
import { removePhoto } from '@/lib/offline/repository'

export function OfflineVisualDamage({
  value,
  checklist,
  photos,
  onChange,
  onPhotosChange,
}: {
  value: OfflineAvariasState
  checklist: OfflineChecklist
  photos: OfflinePhoto[]
  onChange: (value: OfflineAvariasState) => void
  onPhotosChange: () => Promise<void>
}) {
  function updateDamage(localId: string, patch: Record<string, string>) {
    onChange({
      ...value,
      avarias: value.avarias.map((damage) =>
        damage.local_id === localId ? { ...damage, ...patch } : damage
      ),
    })
  }

  return (
    <section className="space-y-4 rounded-[9px] border border-line bg-white p-4">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-[8px] bg-navy-50 text-navy-800">
          <CarFront className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Mapa visual de avarias</h2>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Registro visual independente. Não cria NOK, pendência, OS ou ocorrência.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChange({ modo: 'sem_avarias', avarias: [] })}
          className={`min-h-14 rounded-[8px] border px-3 text-xs font-semibold ${
            value.modo === 'sem_avarias'
              ? 'border-state-ok bg-state-ok-bg text-state-ok'
              : 'border-line'
          }`}
        >
          Sem avarias
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...value, modo: 'com_avarias' })}
          className={`min-h-14 rounded-[8px] border px-3 text-xs font-semibold ${
            value.modo === 'com_avarias'
              ? 'border-amber-400 bg-amber-50 text-amber-800'
              : 'border-line'
          }`}
        >
          Registrar avarias
        </button>
      </div>

      {value.modo === 'com_avarias' && (
        <>
          <div className="grid grid-cols-2 gap-2 rounded-[8px] bg-surface-muted p-3">
            {ZONAS_AVARIA_VISUAL.map((zone) => (
              <button
                type="button"
                key={zone.codigo}
                onClick={() =>
                  onChange({
                    modo: 'com_avarias',
                    avarias: [
                      ...value.avarias,
                      {
                        local_id: crypto.randomUUID(),
                        zona_codigo: zone.codigo,
                        zona_nome: zone.nome,
                        tipo_avaria: '',
                        descricao: '',
                      },
                    ],
                  })
                }
                className="flex min-h-12 items-center justify-center gap-1 rounded-[7px] border border-line bg-white px-2 text-[11px] font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                {zone.nome}
              </button>
            ))}
          </div>

          {value.avarias.map((damage, index) => {
            const damagePhotos = photos.filter(
              (photo) =>
                photo.ownerType === 'VISUAL_DAMAGE' &&
                photo.ownerId === damage.local_id
            )

            return (
              <article
                key={damage.local_id}
                className="space-y-3 rounded-[8px] border border-amber-200 p-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold text-amber-700">
                      AVARIA {index + 1}
                    </p>
                    <p className="text-sm font-semibold">{damage.zona_nome}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remover avaria visual"
                    onClick={async () => {
                      for (const photo of damagePhotos) {
                        await removePhoto(checklist.id, photo.id)
                      }
                      onChange({
                        ...value,
                        avarias: value.avarias.filter(
                          (item) => item.local_id !== damage.local_id
                        ),
                      })
                      await onPhotosChange()
                    }}
                    className="grid h-9 w-9 place-items-center rounded-[7px] border border-red-200 text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <select
                  value={damage.tipo_avaria}
                  onChange={(event) =>
                    updateDamage(damage.local_id, {
                      tipo_avaria: event.target.value,
                    })
                  }
                  className="min-h-11 w-full rounded-[8px] border border-line-strong bg-white px-3 text-base"
                >
                  <option value="">Tipo de avaria *</option>
                  {TIPOS_AVARIA_VISUAL.map((type) => (
                    <option key={type.codigo} value={type.codigo}>
                      {type.nome}
                    </option>
                  ))}
                </select>

                <textarea
                  value={damage.descricao}
                  onChange={(event) =>
                    updateDamage(damage.local_id, {
                      descricao: event.target.value,
                    })
                  }
                  rows={2}
                  placeholder="Descrição da avaria *"
                  className="w-full resize-none rounded-[8px] border border-line-strong p-3 text-base"
                />

                <OfflinePhotoInput
                  checklist={checklist}
                  ownerType="VISUAL_DAMAGE"
                  ownerId={damage.local_id}
                  photos={damagePhotos}
                  onChange={onPhotosChange}
                  required
                />
              </article>
            )
          })}
        </>
      )}
    </section>
  )
}
