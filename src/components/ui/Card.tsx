import type { ReactNode } from 'react'
import { cn } from '@/utils'

interface CardProps {
  children: ReactNode
  className?: string
  padding?: 'none' | 'sm' | 'md' | 'lg'
  onClick?: () => void
}

interface CardHeaderProps {
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function Card({
  children,
  className,
  padding = 'md',
  onClick,
}: CardProps) {
  const paddings = {
    none: '',
    sm: 'p-3',
    md: 'p-4',
    lg: 'p-5',
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[8px] border border-line bg-white shadow-card',
        paddings[padding],
        onClick && 'cursor-pointer transition-colors hover:border-line-strong',
        className
      )}
      onClick={onClick}
    >
      {children}
    </div>
  )
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: CardHeaderProps) {
  return (
    <div
      className={cn(
        'mb-3 flex items-start justify-between gap-4',
        className
      )}
    >
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold text-ink">
          {title}
        </h3>

        {description && (
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
            {description}
          </p>
        )}
      </div>

      {action && (
        <div className="shrink-0">
          {action}
        </div>
      )}
    </div>
  )
}