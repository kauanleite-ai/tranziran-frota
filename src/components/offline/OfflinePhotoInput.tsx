'use client'

import { Camera, ImageIcon, Loader2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { prepararImagemParaPersistencia } from '@/lib/storage'
import { addPhoto, removePhoto } from '@/lib/offline/repository'
import type {
  OfflineChecklist,
  OfflinePhoto,
  OfflinePhotoOwner,
} from '@/lib/offline/types'
import { useToast } from '@/components/ui/Toast'

function PhotoPreview({ photo }: { photo: OfflinePhoto }) {
  const previewUrl = useMemo(() => URL.createObjectURL(photo.blob), [photo.blob])

  useEffect(() => () => URL.revokeObjectURL(previewUrl), [previewUrl])

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={previewUrl}
      alt={photo.originalName}
      className="h-full w-full object-cover"
    />
  )
}

export function OfflinePhotoInput({
  checklist,
  ownerType,
  ownerId,
  photos,
  onChange,
  required = false,
  maxPhotos = 3,
  onCountChange,
}: {
  checklist: OfflineChecklist
  ownerType: OfflinePhotoOwner
  ownerId: string
  photos: OfflinePhoto[]
  onChange: () => Promise<void> | void
  required?: boolean
  maxPhotos?: number
  onCountChange?: (count: number) => void
}) {
  const { error: toastError } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    if (!files.length) return
    if (photos.length + files.length > maxPhotos) {
      toastError(`Máximo de ${maxPhotos} foto(s) neste registro.`)
      return
    }

    setSaving(true)
    try {
      let added = 0
      for (const file of files) {
        if (!file.type.startsWith('image/')) {
          toastError('Apenas arquivos de imagem são permitidos.')
          continue
        }
        if (file.size > 15 * 1024 * 1024) {
          toastError('Imagem muito grande (máx. 15 MB).')
          continue
        }

        const { blob, mimeType } = await prepararImagemParaPersistencia(file)
        await addPhoto({
          checklist,
          ownerType,
          ownerId,
          fileName: file.name,
          mimeType,
          blob,
        })
        added += 1
      }
      await onChange()
      onCountChange?.(photos.length + added)
    } catch (error) {
      const quota =
        error instanceof DOMException && error.name === 'QuotaExceededError'
      toastError(
        quota
          ? 'Armazenamento do dispositivo insuficiente. As fotos existentes foram preservadas.'
          : error instanceof Error
            ? error.message
            : 'Não foi possível salvar a foto neste dispositivo.'
      )
    } finally {
      setSaving(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {photos.map((photo) => (
          <div
            key={photo.id}
            className="relative h-20 w-20 overflow-hidden rounded-[8px] border border-line bg-surface-muted"
          >
            {photo.blob ? (
              <PhotoPreview photo={photo} />
            ) : (
              <div className="grid h-full place-items-center">
                <ImageIcon className="h-5 w-5 text-ink-faint" />
              </div>
            )}
            <button
              type="button"
              aria-label="Remover foto"
              onClick={async () => {
                await removePhoto(checklist.id, photo.id)
                await onChange()
                onCountChange?.(Math.max(0, photos.length - 1))
              }}
              className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-red-600 text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        {photos.length < maxPhotos && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={saving}
            className={`flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-[8px] border-2 border-dashed ${
              required && photos.length === 0
                ? 'border-amber-400 bg-amber-50'
                : 'border-line-strong bg-white'
            }`}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />
            ) : (
              <Camera className="h-5 w-5 text-ink-muted" />
            )}
            <span className="text-[10px] text-ink-muted">Foto offline</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        onChange={handleFiles}
        className="hidden"
      />

      {required && photos.length === 0 && (
        <p className="text-[11px] font-medium text-amber-700">
          Evidência obrigatória pendente.
        </p>
      )}
    </div>
  )
}
