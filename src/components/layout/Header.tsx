'use client'

import { Bell } from 'lucide-react'
import { cn } from '@/utils'

interface HeaderProps {
  eyebrow?: string
  title: string
  subtitle?: string
  action?: React.ReactNode
  className?: string
}

export function Header({
  eyebrow,
  title,
  subtitle,
  action,
  className,
}: HeaderProps) {
  return (
    <header
      className={cn(
        'trz-topbar',
        className
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="trz-page-eyebrow">
            {eyebrow}
          </p>
        )}

        <h1 className="trz-page-title">
          {title}
        </h1>

        {subtitle && (
          <p className="trz-page-subtitle">
            {subtitle}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded-md border border-slate-200 bg-white text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-700"
          aria-label="Notificações"
        >
          <Bell className="h-4 w-4" />
        </button>

        {action}
      </div>
    </header>
  )
}