'use client'

import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Loader2,
} from 'lucide-react'

import {
  FotoUpload,
} from '@/components/checklists/FotoUpload'

import type {
  FotoUploadResult,
} from '@/lib/storage'

import type {
  FotoBaseSlot,
} from '@/lib/actions/checklist-base'


interface Props {
  veiculoId: string
  placa: string
  sessaoId: string

  slots: FotoBaseSlot[]

  fotos: Record<
    string,
    FotoUploadResult[]
  >

  carregando: boolean

  onChange: (
    slotId: string,
    fotos: FotoUploadResult[]
  ) => void

  onVoltar: () => void
  onContinuar: () => void
}


export function MobileChecklistBasePhotos({
  veiculoId,
  placa,
  sessaoId,
  slots,
  fotos,
  carregando,
  onChange,
  onVoltar,
  onContinuar,
}: Props) {

  const obrigatorios =
    slots.filter(
      (slot) =>
        slot.obrigatoria
    )


  const preenchidos =
    obrigatorios.filter(
      (slot) =>
        (
          fotos[slot.id] ??
          []
        ).length > 0
    ).length


  const completo =
    obrigatorios.length === 10 &&
    preenchidos === 10


  if (carregando) {

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-surface-muted px-6">
        <div className="text-center">

          <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />

          <p className="mt-3 text-sm font-semibold text-slate-700">
            Preparando fotos do checklist-base...
          </p>

        </div>
      </div>
    )
  }


  return (

    <div className="min-h-[100dvh] bg-surface-muted">

      <header className="sticky top-0 z-30 border-b border-line bg-white px-4 pb-3 pt-[max(10px,env(safe-area-inset-top))]">

        <div className="flex items-center gap-3">

          <button
            type="button"
            onClick={onVoltar}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-600"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>


          <div className="min-w-0 flex-1">

            <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-blue-600">
              Checklist inicial
            </p>

            <h1 className="truncate text-base font-bold text-slate-950">
              Fotos-base · {placa}
            </h1>

            <p className="text-xs text-slate-500">
              Estado visual inicial do equipamento
            </p>

          </div>


          <div className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
            {preenchidos}/10
          </div>

        </div>

      </header>


      <main className="mx-auto max-w-3xl space-y-4 px-4 py-5 pb-28">

        <section className="rounded-xl border border-blue-100 bg-blue-50 p-4">

          <div className="flex gap-3">

            <Camera className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />

            <div>

              <p className="text-sm font-bold text-blue-950">
                10 fotos obrigatórias
              </p>

              <p className="mt-1 text-xs leading-relaxed text-blue-800">
                Estas imagens registram o estado visual inicial do
                equipamento. Fotos de não conformidade continuam sendo
                registradas separadamente dentro do item correspondente.
              </p>

            </div>

          </div>

        </section>


        {slots.map(
          (slot) => {

            const fotosSlot =
              fotos[slot.id] ??
              []

            const concluido =
              fotosSlot.length >
              0


            return (

              <section
                key={slot.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >

                <div className="flex items-start gap-3 border-b border-slate-100 px-4 py-3">

                  <div
                    className={
                      `grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                        concluido
                          ? 'bg-emerald-50 text-emerald-600'
                          : 'bg-slate-100 text-slate-500'
                      }`
                    }
                  >

                    {
                      concluido
                        ? (
                          <CheckCircle2 className="h-5 w-5" />
                        )
                        : (
                          <ImageIcon className="h-5 w-5" />
                        )
                    }

                  </div>


                  <div className="min-w-0 flex-1">

                    <div className="flex items-center gap-2">

                      <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                        Foto {slot.ordem}
                      </span>

                      {
                        slot.obrigatoria &&
                        (
                          <span className="text-[10px] font-bold text-red-500">
                            OBRIGATÓRIA
                          </span>
                        )
                      }

                    </div>


                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {slot.nome}
                    </p>


                    {
                      slot.descricao &&
                      (
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {slot.descricao}
                        </p>
                      )
                    }

                  </div>

                </div>


                <div className="p-4">

                  <FotoUpload
                    draftSlot={{ kind: 'base', id: slot.id, label: slot.nome }}
                    bucket="checklist-fotos"
                    pasta={
                      `${veiculoId}/inicial-mobile-${sessaoId}/base/${slot.codigo}`
                    }
                    fotos={fotosSlot}
                    onChange={
                      (novasFotos) =>
                        onChange(
                          slot.id,
                          novasFotos
                        )
                    }
                    obrigatorio={slot.obrigatoria}
                    maxFotos={1}
                  />

                </div>

              </section>
            )
          }
        )}

      </main>


      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur">

        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">

          <div>

            <p className="text-xs font-bold text-slate-700">
              {preenchidos} de 10 fotos
            </p>

            <p className="text-[10px] text-slate-500">
              {
                completo
                  ? 'Referência visual completa'
                  : 'Complete todas as posições'
              }
            </p>

          </div>


          <button
            type="button"
            disabled={!completo}
            onClick={onContinuar}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >

            Continuar

            <ChevronRight className="h-4 w-4" />

          </button>

        </div>

      </footer>

    </div>
  )
}
