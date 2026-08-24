'use client'

import { AlertTriangle, FileCheck2 } from 'lucide-react'

import { MobileStatusButtons } from '@/components/mobile/MobileStatusButtons'
import { PneuDetalhamento } from '@/components/checklists/PneuDetalhamento'
import { OfflinePhotoInput } from '@/components/offline/OfflinePhotoInput'
import type {
  OfflineAnswer,
  OfflineChecklist,
  OfflineChecklistItem,
  OfflinePendenciaAtiva,
  OfflinePhoto,
} from '@/lib/offline/types'
import { novoPneuProblema } from '@/types/checklist-defeitos'

export function OfflineChecklistItemCard({
  item,
  answer,
  checklist,
  photos,
  inherited,
  snapshotAt,
  validationKeys,
  onValidationKeysChange,
  onAnswerChange,
  onPhotosChange,
}: {
  item: OfflineChecklistItem
  answer?: OfflineAnswer
  checklist: OfflineChecklist
  photos: OfflinePhoto[]
  inherited: OfflinePendenciaAtiva[]
  snapshotAt: string
  validationKeys: string[]
  onValidationKeysChange: (keys: string[]) => void
  onAnswerChange: (answer: OfflineAnswer) => void
  onPhotosChange: () => Promise<void>
}) {
  if (item.documento_central) {
    const document = item.documento_central
    return (
      <article className="rounded-[9px] border border-line bg-white p-4">
        <div className="flex items-start gap-3">
          <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
          <div>
            <h3 className="text-sm font-semibold">{item.nome}</h3>
            <p className="mt-1 text-xs text-ink-muted">{document.titulo}</p>
            <p
              className={`mt-2 text-xs font-semibold ${
                document.regular ? 'text-state-ok' : 'text-state-danger'
              }`}
            >
              {document.regular ? 'Regular no snapshot' : 'Requer atenção'}
            </p>
            <p className="mt-1 text-[10px] text-ink-faint">
              Central de Documentos · atualizado {new Date(snapshotAt).toLocaleString('pt-BR')}
            </p>
          </div>
        </div>
      </article>
    )
  }

  if (!answer) return null
  const currentAnswer = answer

  const requiredByNature = Boolean(item.foto_politica?.exige_na_natureza)
  const requiredByNok =
    answer.answer === 'nao_ok' && item.foto_politica?.exige_se_nao_ok !== false
  const photoRequired = requiredByNature || requiredByNok
  const possibleDefects = item.defeitos_possiveis ?? []

  function change(patch: Partial<OfflineAnswer>) {
    onAnswerChange({
      ...currentAnswer,
      ...patch,
      updatedAt: new Date().toISOString(),
    })
  }

  if (item.tipo_detalhamento === 'foto_evidencia') {
    return (
      <article className="space-y-3 rounded-[9px] border border-line bg-white p-4">
        <div>
          <h3 className="text-sm font-semibold">{item.nome}</h3>
          {item.descricao && (
            <p className="mt-1 text-xs leading-5 text-ink-muted">{item.descricao}</p>
          )}
        </div>
        <OfflinePhotoInput
          checklist={checklist}
          ownerType="ANSWER"
          ownerId={item.id}
          photos={photos}
          onChange={onPhotosChange}
          onCountChange={(count) =>
            change({
              answer: count > 0 ? 'ok' : null,
              notes: '',
              defectIds: [],
              tires: [],
            })
          }
          required
          maxPhotos={1}
        />
      </article>
    )
  }

  return (
    <article className="space-y-4 rounded-[9px] border border-line bg-white p-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-semibold leading-5">{item.nome}</h3>
          {item.item_critico && (
            <span className="shrink-0 text-[10px] font-semibold text-state-danger">
              CRÍTICO
            </span>
          )}
        </div>
        {item.descricao && (
          <p className="mt-1 text-xs leading-5 text-ink-muted">{item.descricao}</p>
        )}
      </div>

      {inherited.length > 0 && (
        <div className="space-y-2 rounded-[8px] border border-amber-200 bg-amber-50 p-3">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            <p className="text-xs font-semibold">Pendência herdada do snapshot</p>
          </div>
          {inherited.map((pending) => {
            const key = [
              pending.ordem_id,
              pending.item_id,
              pending.defeito_id,
              JSON.stringify(pending.contexto_chave ?? {}),
            ].join('|')
            return (
              <label key={key} className="flex gap-2 text-xs text-amber-950">
                <input
                  type="checkbox"
                  checked={validationKeys.includes(key)}
                  onChange={(event) =>
                    onValidationKeysChange(
                      event.target.checked
                        ? [...validationKeys, key]
                        : validationKeys.filter((item) => item !== key)
                    )
                  }
                />
                <span>
                  OS {pending.ordem_numero} · {pending.defeito_nome}
                  <span className="block text-[10px] text-amber-700">
                    Marque apenas se aparenta corrigida; o setor fará a validação.
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      )}

      <MobileStatusButtons
        value={answer.answer}
        onChange={(value) =>
          change({
            answer: value,
            defectIds: value === 'nao_ok' ? answer.defectIds : [],
            tires: value === 'nao_ok' ? answer.tires : [],
          })
        }
      />

      {answer.answer === 'nao_ok' && item.tipo_detalhamento === 'pneu' && (
        <PneuDetalhamento
          defeitos={possibleDefects}
          pneus={answer.tires.length ? answer.tires : [novoPneuProblema()]}
          onChange={(tires) =>
            change({
              tires,
              defectIds: [...new Set(tires.flatMap((tire) => tire.defeito_ids))],
            })
          }
          mobile
        />
      )}

      {answer.answer === 'nao_ok' &&
        item.tipo_detalhamento !== 'pneu' &&
        possibleDefects.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold">Defeitos identificados *</legend>
            {possibleDefects.map((defect) => (
              <label
                key={defect.id}
                className="flex min-h-11 items-center gap-2 rounded-[7px] border border-line px-3 text-xs"
              >
                <input
                  type="checkbox"
                  checked={answer.defectIds.includes(defect.id)}
                  onChange={(event) =>
                    change({
                      defectIds: event.target.checked
                        ? [...answer.defectIds, defect.id]
                        : answer.defectIds.filter((id) => id !== defect.id),
                    })
                  }
                />
                <span className="flex-1">
                  {defect.nome}
                  <span className="block text-[10px] text-ink-muted">
                    {defect.grupo_nome}
                  </span>
                </span>
                {defect.impeditivo && (
                  <span className="text-[9px] font-semibold text-state-danger">IMPEDITIVO</span>
                )}
              </label>
            ))}
          </fieldset>
        )}

      {answer.answer && (
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold">
            Observação{answer.answer === 'nao_ok' ? ' *' : ''}
          </span>
          <textarea
            value={answer.notes}
            onChange={(event) => change({ notes: event.target.value })}
            rows={3}
            className="w-full resize-none rounded-[8px] border border-line-strong p-3 text-base"
            placeholder="Descreva a condição encontrada."
          />
        </label>
      )}

      {(answer.answer || requiredByNature) && (
        <div>
          <p className="mb-2 text-xs font-semibold">
            Evidência fotográfica{photoRequired ? ' *' : ''}
          </p>
          <OfflinePhotoInput
            checklist={checklist}
            ownerType="ANSWER"
            ownerId={item.id}
            photos={photos}
            onChange={onPhotosChange}
            required={photoRequired}
          />
        </div>
      )}
    </article>
  )
}
