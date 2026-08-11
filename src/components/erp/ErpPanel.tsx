import { cn } from '@/utils'

interface ErpPanelProps {
  title?: string
  description?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
  noPadding?: boolean
}

export function ErpPanel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  noPadding = false,
}: ErpPanelProps) {
  const hasHeader =
    Boolean(title) ||
    Boolean(description) ||
    Boolean(actions)

  return (
    <section
      className={cn(
        'trz-panel',
        className
      )}
    >
      {hasHeader && (
        <div className="trz-panel-header">
          <div className="min-w-0">
            {title && (
              <h2 className="trz-panel-title">
                {title}
              </h2>
            )}

            {description && (
              <p className="trz-panel-description">
                {description}
              </p>
            )}
          </div>

          {actions && (
            <div className="shrink-0">
              {actions}
            </div>
          )}
        </div>
      )}

      <div
        className={cn(
          !noPadding && 'trz-panel-body',
          bodyClassName
        )}
      >
        {children}
      </div>
    </section>
  )
}