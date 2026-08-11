'use client'

import { cn } from '@/utils'

export type ErpMetricTone =
  | 'neutral'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'orange'
  | 'red'
  | 'purple'

export interface ErpMetricItem {
  key: string
  label: string
  value: string | number
  tone?: ErpMetricTone
}

interface ErpMetricStripProps {
  items: ErpMetricItem[]
  activeKey?: string
  onSelect?: (key: string) => void
  columns?: 4 | 5 | 6
}

export function ErpMetricStrip({
  items,
  activeKey,
  onSelect,
  columns = 5,
}: ErpMetricStripProps) {
  return (
    <section
      className="trz-metric-strip"
      data-columns={columns}
    >
      {items.map((item) => {
        const active =
          activeKey === item.key

        const content = (
          <>
            <div className="trz-metric-label">
              {item.tone &&
                item.tone !== 'neutral' && (
                  <span
                    className={cn(
                      'trz-metric-dot',
                      `is-${item.tone}`
                    )}
                  />
                )}

              <span className="truncate">
                {item.label}
              </span>
            </div>

            <strong className="trz-metric-value">
              {item.value}
            </strong>
          </>
        )

        if (!onSelect) {
          return (
            <div
              key={item.key}
              className={cn(
                'trz-metric-cell',
                active && 'is-active'
              )}
            >
              {content}
            </div>
          )
        }

        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(item.key)}
            aria-pressed={active}
            className={cn(
              'trz-metric-cell',
              active && 'is-active'
            )}
          >
            {content}
          </button>
        )
      })}
    </section>
  )
}