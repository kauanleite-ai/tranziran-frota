import {
  type ReactNode,
} from 'react'

import { cn } from '@/utils'


export type StatusTone =
  | 'ok'
  | 'warn'
  | 'danger'
  | 'idle'
  | 'info'


const TONES:
Record<
  StatusTone,
  string
> = {

  ok:
    'bg-state-ok',

  warn:
    'bg-state-warn',

  danger:
    'bg-state-danger',

  idle:
    'bg-ink-faint',

  info:
    'bg-navy-700',
}


export function StatusDot({
  tone = 'idle',
  children,
  className,
}: {
  tone?: StatusTone
  children: ReactNode
  className?: string
}) {

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-sm text-ink',
        className
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          TONES[tone]
        )}
        aria-hidden
      />

      {children}
    </span>
  )
}