'use client'

import {
  AlertTriangle,
  Ban,
  Check,
  Minus,
} from 'lucide-react'

import {
  cn,
} from '@/utils'

import type {
  StatusResposta,
} from '@/components/checklists/StatusSelector'


interface Props {

  value:
    StatusResposta |
    null

  onChange:
    (
      value:
        StatusResposta
    ) => void
}


const opcoes:
Array<{

  value:
    StatusResposta

  titulo:
    string

  curto:
    string

  icon:
    typeof Check

  ativo:
    string

}> = [

  {
    value:
      'ok',

    titulo:
      'OK',

    curto:
      'OK',

    icon:
      Check,

    ativo:
      'border-state-ok bg-state-ok-bg text-state-ok',
  },

  {
    value:
      'nao_ok',

    titulo:
      'Avaria',

    curto:
      'Avaria',

    icon:
      AlertTriangle,

    ativo:
      'border-state-danger bg-state-danger-bg text-state-danger',
  },

  {
    value:
      'nao_tem',

    titulo:
      'Não tem',

    curto:
      'Não tem',

    icon:
      Minus,

    ativo:
      'border-ink-muted bg-surface-muted text-ink-secondary',
  },

  {
    value:
      'nao_aplica',

    titulo:
      'Não se aplica',

    curto:
      'N/A',

    icon:
      Ban,

    ativo:
      'border-line-strong bg-surface-subtle text-ink-muted',
  },
]


export function MobileStatusButtons({
  value,
  onChange,
}: Props) {

  function selecionar(
    resposta:
      StatusResposta
  ) {

    if (
      typeof navigator !==
        'undefined' &&
      typeof navigator.vibrate ===
        'function'
    ) {

      navigator.vibrate(
        10
      )
    }


    onChange(
      resposta
    )
  }


  return (
    <div
      className="
        grid grid-cols-2
        gap-2
      "
    >

      {
        opcoes.map(
          (
            opcao
          ) => {

            const Icon =
              opcao.icon


            const ativo =
              value ===
              opcao.value


            return (
              <button
                key={
                  opcao.value
                }
                type="button"
                aria-pressed={
                  ativo
                }
                onClick={() =>
                  selecionar(
                    opcao.value
                  )
                }
                className={cn(
                  `
                    flex
                    min-h-touch
                    items-center
                    justify-center
                    gap-2
                    rounded-[8px]
                    border-[1.5px]
                    px-3
                    text-sm
                    font-medium
                    transition-colors
                    active:scale-[0.99]
                  `,
                  ativo
                    ? opcao.ativo
                    : 'border-line bg-white text-ink-secondary'
                )}
              >

                <Icon
                  className="
                    h-4 w-4
                    shrink-0
                  "
                  strokeWidth={1.75}
                />


                <span>
                  {opcao.curto}
                </span>

              </button>
            )
          }
        )
      }

    </div>
  )
}