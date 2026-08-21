import {
  type ReactNode,
} from 'react'

import { cn } from '@/utils'


export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center',
        'px-6 py-16 text-center',
        className
      )}
    >

      {
        icon &&
        (
          <div className="mb-3 text-ink-faint">
            {icon}
          </div>
        )
      }


      <p className="text-base font-semibold text-ink">
        {title}
      </p>


      {
        description &&
        (
          <p
            className="
              mt-1 max-w-sm
              text-sm text-ink-muted
            "
          >
            {description}
          </p>
        )
      }


      {
        action &&
        (
          <div className="mt-5">
            {action}
          </div>
        )
      }

    </div>
  )
}