import type { ReactNode } from 'react'
import { cn } from '@/utils'

interface BadgeProps {
  children: ReactNode
  variant?: 'green' | 'red' | 'yellow' | 'blue' | 'gray' | 'orange' | 'purple'
  className?: string
}

const dotClasses = {
  green: 'bg-state-ok',
  red: 'bg-state-danger',
  yellow: 'bg-state-warn',
  blue: 'bg-navy-700',
  gray: 'bg-ink-faint',
  orange: 'bg-state-warn',
  purple: 'bg-navy-600',
}

const textClasses = {
  green: 'text-state-ok',
  red: 'text-state-danger',
  yellow: 'text-state-warn',
  blue: 'text-navy-700',
  gray: 'text-ink-muted',
  orange: 'text-state-warn',
  purple: 'text-navy-700',
}

export function Badge({
  children,
  variant = 'gray',
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex min-h-5 items-center gap-2 whitespace-nowrap text-[11px] font-medium',
        textClasses[variant],
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          dotClasses[variant]
        )}
      />

      <span>{children}</span>
    </span>
  )
}