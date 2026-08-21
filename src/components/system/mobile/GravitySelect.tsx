'use client'

import { cn } from '@/utils'


export type Gravidade =
  | 'leve'
  | 'moderada'
  | 'critica'


const NIVEIS = [

  {
    value:
      'leve' as const,
    label:
      'Leve — pode rodar',
    dot:
      'bg-ink-faint',
    active:
      'border-ink-muted bg-surface-subtle',
  },

  {
    value:
      'moderada' as const,
    label:
      'Moderada — requer atenção',
    dot:
      'bg-state-warn',
    active:
      'border-state-warn bg-state-warn-bg',
  },

  {
    value:
      'critica' as const,
    label:
      'Crítica — impede operação',
    dot:
      'bg-state-danger',
    active:
      'border-state-danger bg-state-danger-bg',
  },
]


export function GravitySelect({
  value,
  onChange,
}: {
  value:
    Gravidade |
    null

  onChange:
    (
      value: Gravidade
    ) => void
}) {

  return (
    <div
      role="radiogroup"
      className="space-y-2"
    >

      {
        NIVEIS.map(
          (
            nivel
          ) => {

            const active =
              value ===
              nivel.value


            return (
              <button
                type="button"
                key={
                  nivel.value
                }
                role="radio"
                aria-checked={
                  active
                }
                onClick={() =>
                  onChange(
                    nivel.value
                  )
                }
                className={cn(
                  'flex min-h-[52px] w-full items-center gap-3',
                  'rounded-[8px] border bg-white px-3.5',
                  'text-left text-sm transition-colors duration-100',
                  active
                    ? `border-[1.5px] ${nivel.active}`
                    : 'border-line-strong'
                )}
              >

                <span
                  className={cn(
                    'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border',
                    active
                      ? 'border-current'
                      : 'border-line-strong'
                  )}
                >
                  {
                    active &&
                    (
                      <span
                        className="
                          h-2 w-2
                          rounded-full
                          bg-current
                        "
                      />
                    )
                  }
                </span>


                <span
                  className={cn(
                    'h-2 w-2 shrink-0 rounded-full',
                    nivel.dot
                  )}
                />


                <span className="text-ink">
                  {nivel.label}
                </span>

              </button>
            )
          }
        )
      }

    </div>
  )
}