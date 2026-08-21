'use client'

import {
  AlertTriangle,
  Ban,
  CheckCircle2,
} from 'lucide-react'

import {
  cn,
} from '@/utils'


/*
  "nao_tem" permanece no tipo apenas para compatibilidade
  com checklists historicos.

  Novos checklists exibem somente:

  Conforme
  Não conforme
  Não se aplica
*/

export type StatusResposta =
  | 'ok'
  | 'nao_tem'
  | 'nao_ok'
  | 'nao_aplica'


interface StatusSelectorProps {
  value:
    StatusResposta | null

  onChange:
    (
      value:
        StatusResposta
    ) => void
}


const OPCOES = [
  {
    value:
      'ok' as const,

    label:
      'Conforme',

    icon:
      CheckCircle2,

    ativo:
      'border-emerald-600 bg-emerald-600 text-white shadow-sm',

    inativo:
      'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700',
  },

  {
    value:
      'nao_ok' as const,

    label:
      'Não conforme',

    icon:
      AlertTriangle,

    ativo:
      'border-red-600 bg-red-600 text-white shadow-sm',

    inativo:
      'border-slate-200 bg-white text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700',
  },

  {
    value:
      'nao_aplica' as const,

    label:
      'Não se aplica',

    icon:
      Ban,

    ativo:
      'border-slate-500 bg-slate-500 text-white shadow-sm',

    inativo:
      'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50',
  },
]


export function StatusSelector({
  value,
  onChange,
}: StatusSelectorProps) {

  return (

    <div className="flex flex-wrap items-center justify-end gap-1.5">

      {OPCOES.map(
        (
          opcao
        ) => {

          const ativo =
            value ===
            opcao.value

          const Icon =
            opcao.icon


          return (

            <button
              key={
                opcao.value
              }

              type="button"

              onClick={() =>
                onChange(
                  opcao.value
                )
              }

              className={cn(
                `
                  inline-flex
                  min-h-9
                  items-center
                  justify-center
                  gap-1.5
                  whitespace-nowrap
                  rounded-lg
                  border
                  px-3
                  py-2
                  text-xs
                  font-semibold
                  transition-all
                `,

                ativo
                  ? opcao.ativo
                  : opcao.inativo
              )}
            >

              <Icon className="h-3.5 w-3.5 shrink-0" />

              <span>
                {
                  opcao.label
                }
              </span>

            </button>
          )
        }
      )}

    </div>
  )
}