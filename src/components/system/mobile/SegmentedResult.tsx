'use client'

import {
  Ban,
  Check,
  MinusCircle,
  TriangleAlert,
} from 'lucide-react'

import { cn } from '@/utils'


export type ChecklistResult =
  | 'ok'
  | 'nao_ok'
  | 'nao_tem'
  | 'nao_aplica'


const OPTIONS = [

  {
    value:
      'ok' as const,
    label:
      'OK',
    Icon:
      Check,
    active:
      'border-state-ok bg-state-ok-bg text-state-ok',
  },

  {
    value:
      'nao_ok' as const,
    label:
      'Avaria',
    Icon:
      TriangleAlert,
    active:
      'border-state-danger bg-state-danger-bg text-state-danger',
  },

  {
    value:
      'nao_tem' as const,
    label:
      'Não tem',
    Icon:
      MinusCircle,
    active:
      'border-state-warn bg-state-warn-bg text-state-warn',
  },

  {
    value:
      'nao_aplica' as const,
    label:
      'N/A',
    Icon:
      Ban,
    active:
      'border-ink-muted bg-surface-subtle text-ink-secondary',
  },
]


export function SegmentedResult({
  value,
  onChange,
}: {
  value:
    ChecklistResult |
    null

  onChange:
    (
      value: ChecklistResult
    ) => void
}) {

  return (
    <div
      role="radiogroup"
      className="
        grid grid-cols-2
        gap-2
        sm:grid-cols-4
      "
    >

      {
        OPTIONS.map(
          (
            option
          ) => {

            const active =
              value ===
              option.value

            const Icon =
              option.Icon


            return (
              <button
                type="button"
                key={
                  option.value
                }
                role="radio"
                aria-checked={
                  active
                }
                onClick={() => {

                  onChange(
                    option.value
                  )

                  if (
                    'vibrate' in
                    navigator
                  ) {
                    navigator.vibrate(
                      10
                    )
                  }
                }}
                className={cn(
                  'flex min-h-touch items-center justify-center gap-1.5',
                  'rounded-[8px] border text-sm font-medium',
                  'transition-colors duration-100 active:scale-[0.98]',
                  active
                    ? `border-[1.5px] ${option.active}`
                    : 'border-line-strong bg-white text-ink-muted'
                )}
              >

                <Icon
                  className="h-4 w-4"
                  strokeWidth={2}
                />

                {
                  option.label
                }

              </button>
            )
          }
        )
      }

    </div>
  )
}