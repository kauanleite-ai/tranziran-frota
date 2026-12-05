'use client'

import { useState, useRef, useLayoutEffect } from 'react'
import { Camera, X, Loader2, ImageIcon } from 'lucide-react'
import { cn } from '@/utils'
import { uploadFoto, type FotoUploadResult } from '@/lib/storage'
import { useToast } from '@/components/ui/Toast'
import { enviarLoteFotos } from '@/lib/foto-upload-lote'

interface FotoUploadProps {
  bucket: 'checklist-fotos' | 'auditoria-fotos' | 'ocorrencia-fotos'
  pasta: string
  fotos: FotoUploadResult[]
  onChange: (fotos: FotoUploadResult[]) => void
  obrigatorio?: boolean
  maxFotos?: number
}

export function FotoUpload({ bucket, pasta, fotos, onChange, obrigatorio, maxFotos = 3 }: FotoUploadProps) {
  const { error: toastError } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const emEnvio = useRef(false)
  const publicarAtual = useRef(onChange)
  useLayoutEffect(() => { publicarAtual.current = onChange }, [onChange])
  const [previews, setPreviews] = useState<Map<string, string>>(new Map())

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0 || emEnvio.current) return

    emEnvio.current = true
    setEnviando(true)
    try {
      await enviarLoteFotos(files, fotos, maxFotos, async (file) => {
        const resultado = await uploadFoto(file, bucket, pasta)
        const previewUrl = URL.createObjectURL(file)
        setPreviews((prev) => new Map(prev).set(resultado.storage_path, previewUrl))
        return resultado
      }, toastError, (novas) => publicarAtual.current(novas))
    } finally {
      emEnvio.current = false
      setEnviando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function removerFoto(path: string) {
    if (emEnvio.current) return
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
                disabled={enviando}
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
            disabled={enviando}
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
