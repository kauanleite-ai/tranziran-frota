'use client'

import { useState, useRef, useLayoutEffect } from 'react'
import { Camera, X, Loader2, ImageIcon } from 'lucide-react'
import { cn } from '@/utils'
import { uploadFoto, type FotoUploadResult } from '@/lib/storage'
import { useToast } from '@/components/ui/Toast'
import { enviarLoteFotos } from '@/lib/foto-upload-lote'
import { useDraftPhotoScope } from '@/components/mobile/MobileDraftPhotoScope'
import { getBrowserChecklistDraftRepository } from '@/lib/checklist-drafts/indexed-db'
import { sameSlot, type DraftPhotoSlot, type DraftPhoto } from '@/lib/checklist-drafts/photo-queue'
import { prepareDraftPhoto, uploadDraftPhoto } from '@/lib/checklist-drafts/photo-upload'

interface FotoUploadProps {
  bucket: 'checklist-fotos' | 'auditoria-fotos' | 'ocorrencia-fotos'
  pasta: string
  fotos: FotoUploadResult[]
  onChange: (fotos: FotoUploadResult[]) => void
  obrigatorio?: boolean
  maxFotos?: number
  draftSlot?: DraftPhotoSlot
}

export function FotoUpload({ bucket, pasta, fotos, onChange, obrigatorio, maxFotos = 3, draftSlot }: FotoUploadProps) {
  const { error: toastError } = useToast()
  const context = useDraftPhotoScope()
  const scope = draftSlot && bucket === 'checklist-fotos' ? context : null
  const pending = scope && draftSlot ? scope.photos.filter(photo => sameSlot(photo.slot, draftSlot)) : []
  const fotosAtual = useRef(fotos)
  const mounted = useRef(false)
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useLayoutEffect(() => { fotosAtual.current = fotos }, [fotos])
  const inputRef = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const emEnvio = useRef(false)
  const publicarAtual = useRef(onChange)
  useLayoutEffect(() => { publicarAtual.current = onChange }, [onChange])
  const [previews, setPreviews] = useState<Map<string, string>>(new Map())

  async function sendLocalBatch(batch: readonly DraftPhoto[]) {
    if (!scope) return
    const repo = getBrowserChecklistDraftRepository()
    const results: FotoUploadResult[] = []
    try {
      for (const photo of batch) {
        const result = await uploadDraftPhoto(photo, scope.userId)
        await repo.markPhotoUploaded(scope.userId, scope.draftId, photo.id)
        results.push(result)
        if (mounted.current) {
          const previewUrl = URL.createObjectURL(photo.blob)
          setPreviews(previous => new Map(previous).set(result.storage_path, previewUrl))
        }
      }
    } finally {
      if (mounted.current && results.length) {
        const current = fotosAtual.current
        const additions = results.filter(result => !current.some(existing => existing.storage_path === result.storage_path))
        if (current.length + additions.length > maxFotos) throw new Error('Limite de fotos atingido. Cópias locais preservadas.')
        if (additions.length) publicarAtual.current([...current, ...additions])
      }
    }
  }

  async function recoverPhotos() {
    if (!scope || !draftSlot || emEnvio.current || !scope.begin()) return
    emEnvio.current = true; setEnviando(true)
    try {
      const batch = (await getBrowserChecklistDraftRepository().listPhotos(scope.userId, scope.draftId)).filter(photo => sameSlot(photo.slot, draftSlot))
      await sendLocalBatch(batch)
    } catch (err) { toastError(err instanceof Error ? err.message : 'Falha ao recuperar fotos.') }
    finally { emEnvio.current = false; if (mounted.current) setEnviando(false); scope.end(); await scope.refresh() }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0 || emEnvio.current) return

    if (scope && (!scope.ready || !scope.begin())) { e.target.value = ''; return }
    emEnvio.current = true
    setEnviando(true)
    try {
      if (scope && draftSlot) {
        if (fotosAtual.current.length + files.length > maxFotos) throw new Error(`Máximo de ${maxFotos} foto(s) por item.`)
        const validFiles = files.filter(file => {
          if (file.type.startsWith('image/') && file.size > 0 && file.size <= 15 * 1024 * 1024) return true
          toastError('Selecione uma imagem válida de até 15 MB.')
          return false
        })
        if (!validFiles.length) return
        await scope.flush()
        const captures = await Promise.all(validFiles.map(file => prepareDraftPhoto(file, draftSlot, pasta)))
        const batch = await getBrowserChecklistDraftRepository().capturePhotos(scope.userId, scope.draftId, captures, maxFotos, fotosAtual.current.length)
        await scope.refresh()
        await sendLocalBatch(batch)
        return
      }
      await enviarLoteFotos(files, fotos, maxFotos, async (file) => {
        const resultado = await uploadFoto(file, bucket, pasta)
        const previewUrl = URL.createObjectURL(file)
        setPreviews((prev) => new Map(prev).set(resultado.storage_path, previewUrl))
        return resultado
      }, toastError, (novas) => publicarAtual.current(novas))
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Erro ao enviar foto.')
    } finally {
      if (scope) { scope.end(); await scope.refresh() }
      emEnvio.current = false
      if (mounted.current) setEnviando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function removerFoto(path: string) {
    if (emEnvio.current || (scope && (scope.busy || pending.length > 0))) return
    onChange(fotos.filter((f) => f.storage_path !== path))
    const preview = previews.get(path)
    if (preview) URL.revokeObjectURL(preview)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        {fotos.map((foto) => {
          const preview = previews.get(foto.storage_path)
          return (
            <div
              key={foto.storage_path}
              className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 group shrink-0"
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={foto.nome_original} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <ImageIcon className="w-5 h-5 text-slate-300" />
                </div>
              )}
              <button
                type="button"
                onClick={() => removerFoto(foto.storage_path)}
                disabled={enviando || !!(scope && (scope.busy || pending.length > 0))}
                aria-label={`Remover ${foto.nome_original}`}
                className="absolute top-0.5 right-0.5 w-4 h-4 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center transition-colors"
              >
                <X className="w-2.5 h-2.5 text-white" />
              </button>
            </div>
          )
        })}

        {fotos.length < maxFotos && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={enviando || !!(scope && (!scope.ready || scope.busy || pending.length > 0))}
            className={cn(
              'w-16 h-16 rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0',
              obrigatorio && fotos.length === 0
                ? 'border-orange-300 bg-orange-50 hover:bg-orange-100'
                : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50'
            )}
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
            ) : (
              <>
                <Camera className="w-4 h-4 text-slate-400" />
                <span className="text-[9px] text-slate-400">Foto</span>
              </>
            )}
          </button>
        )}
      </div>

      {pending.length > 0 && (
        <button type="button" disabled={enviando || !!scope?.busy || !scope?.ready} onClick={() => void recoverPhotos()} className="min-h-11 rounded border border-amber-300 bg-amber-50 px-3 text-sm text-amber-900">
          Recuperar {pending.length} foto(s) locais
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />

      {obrigatorio && fotos.length === 0 && (
        <p className="text-xs text-orange-500">Foto obrigatória para este item</p>
      )}
    </div>
  )
}
