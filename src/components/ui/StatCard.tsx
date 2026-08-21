import type { LucideIcon } from 'lucide-react'
import { cn } from '@/utils'

interface StatCardProps {
  title: string
  value: string | number
  subtitle?: string
  icon: LucideIcon
  color?: 'blue' | 'green' | 'red' | 'yellow' | 'orange' | 'purple' | 'slate'
  onClick?: () => void
}

const iconTone = {
  blue: 'text-navy-700',
  green: 'text-state-ok',
  red: 'text-state-danger',
  yellow: 'text-state-warn',
  orange: 'text-state-warn',
  purple: 'text-navy-700',
  slate: 'text-ink-muted',
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color = 'blue',
  onClick,
}: StatCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'flex min-h-[96px] items-start gap-3 rounded-[8px] border border-line bg-white p-4 shadow-card',
        onClick && 'cursor-pointer transition-colors hover:border-line-strong'
      )}
    >
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-[6px] border border-line bg-surface-subtle">
        <Icon
          className={cn('h-4 w-4', iconTone[color])}
          strokeWidth={1.75}
        />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-medium text-ink-muted">
          {title}
        </p>

        <p className="tabular mt-1 text-[24px] font-semibold leading-none tracking-[-0.035em] text-ink">
          {value}
        </p>

        {subtitle && (
          <p className="mt-1.5 truncate text-[10px] text-ink-faint">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  )
}