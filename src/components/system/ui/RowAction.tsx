'use client'

import {
  type ReactNode,
} from 'react'

import {
  cn,
} from '@/utils'


export function RowAction({
  label,
  icon,
  onClick,
  tone = 'default',
  disabled = false,
}: {
  label: string
  icon: ReactNode
  onClick?: () => void
  tone?: 'default' | 'danger'
  disabled?: boolean
}) {

  return (
    <button
      type="button"
      onClick={
        onClick
      }
      disabled={
        disabled
      }
      title={
        label
      }
      aria-label={
        label
      }
      className={cn(
        'grid h-8 w-8 place-items-center rounded-[6px] transition-colors',
        'disabled:pointer-events-none disabled:opacity-30',
        tone === 'danger'
          ? 'text-state-danger/65 hover:bg-state-danger-bg hover:text-state-danger'
          : 'text-ink-faint hover:bg-line-soft hover:text-ink'
      )}
    >
      {icon}
    </button>
  )
}