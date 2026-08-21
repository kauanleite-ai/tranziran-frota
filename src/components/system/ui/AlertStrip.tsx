'use client'

import {
  AlertTriangle,
  CircleAlert,
  Info,
} from 'lucide-react'

import { cn } from '@/utils'


type Tone =
  | 'warn'
  | 'danger'
  | 'info'


const TONES = {

  warn: {
    wrap:
      'border-state-warn/20 bg-state-warn-bg',
    bar:
      'bg-state-warn',
    text:
      'text-state-warn',
    Icon:
      AlertTriangle,
  },

  danger: {
    wrap:
      'border-state-danger/20 bg-state-danger-bg',
    bar:
      'bg-state-danger',
    text:
      'text-state-danger',
    Icon:
      CircleAlert,
  },

  info: {
    wrap:
      'border-navy-700/15 bg-state-info-bg',
    bar:
      'bg-navy-700',
    text:
      'text-navy-700',
    Icon:
      Info,
  },
} satisfies Record<
  Tone,
  {
    wrap: string
    bar: string
    text: string
    Icon: typeof AlertTriangle
  }
>


export function AlertStrip({
  tone = 'warn',
  message,
  actionLabel,
  onAction,
}: {
  tone?: Tone
  message: string
  actionLabel?: string
  onAction?: () => void
}) {

  const config =
    TONES[tone]

  const Icon =
    config.Icon


  return (
    <div
      className={cn(
        'relative flex min-h-10 items-center gap-2.5',
        'border-y px-6',
        config.wrap
      )}
    >

      <span
        className={cn(
          'absolute left-0 top-0 h-full w-[3px]',
          config.bar
        )}
        aria-hidden
      />


      <Icon
        className={cn(
          'h-4 w-4 shrink-0',
          config.text
        )}
        strokeWidth={1.75}
      />


      <p
        className={cn(
          'text-sm',
          config.text
        )}
      >
        {message}
      </p>


      {
        actionLabel &&
        (
          <button
            type="button"
            onClick={onAction}
            className={cn(
              'ml-auto text-sm font-medium',
              'underline underline-offset-2',
              config.text
            )}
          >
            {actionLabel}
          </button>
        )
      }

    </div>
  )
}