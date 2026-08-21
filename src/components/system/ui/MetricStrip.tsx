import {
  type ReactNode,
} from 'react'

import {
  cn,
} from '@/utils'


export type MetricTone =
  | 'neutral'
  | 'ok'
  | 'warn'
  | 'danger'
  | 'info'


type Metric = {
  label: string
  value: string | number
  description?: string
  icon?: ReactNode
  tone?: MetricTone
}


const DOT:
Record<
  MetricTone,
  string
> = {

  neutral:
    'bg-ink-faint',

  ok:
    'bg-state-ok',

  warn:
    'bg-state-warn',

  danger:
    'bg-state-danger',

  info:
    'bg-navy-700',
}


const VALUE:
Record<
  MetricTone,
  string
> = {

  neutral:
    'text-ink',

  ok:
    'text-state-ok',

  warn:
    'text-state-warn',

  danger:
    'text-state-danger',

  info:
    'text-navy-900',
}


export function MetricStrip({
  metrics,
  columns = 4,
}: {
  metrics: Metric[]
  columns?: 2 | 3 | 4 | 5 | 6
}) {

  const gridClass =
    columns === 6
      ? 'xl:grid-cols-6'
      : columns === 5
        ? 'xl:grid-cols-5'
        : columns === 4
          ? 'xl:grid-cols-4'
          : columns === 3
            ? 'xl:grid-cols-3'
            : 'xl:grid-cols-2'


  return (
    <div
      className={cn(
        'grid grid-cols-2 overflow-hidden rounded-[8px] border border-line bg-white',
        'md:grid-cols-3',
        gridClass
      )}
    >

      {
        metrics.map(
          (
            metric,
            index
          ) => {

            const tone =
              metric.tone ??
              'neutral'


            return (
              <div
                key={
                  metric.label
                }
                className={cn(
                  'relative min-h-[86px] border-line px-4 py-3.5',
                  index <
                    metrics.length - 1 &&
                    'border-r'
                )}
              >

                <div
                  className="
                    flex items-start
                    justify-between
                    gap-3
                  "
                >

                  <div className="min-w-0">

                    <div
                      className="
                        flex items-center
                        gap-2
                      "
                    >

                      <span
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full',
                          DOT[tone]
                        )}
                      />


                      <p
                        className="
                          truncate
                          text-[11px]
                          font-medium
                          text-ink-muted
                        "
                      >
                        {metric.label}
                      </p>

                    </div>


                    <p
                      className={cn(
                        'tabular mt-1 text-[22px] font-semibold tracking-[-0.03em]',
                        VALUE[tone]
                      )}
                    >
                      {metric.value}
                    </p>

                  </div>


                  {
                    metric.icon &&
                    (
                      <div
                        className="
                          shrink-0
                          text-ink-faint
                        "
                      >
                        {metric.icon}
                      </div>
                    )
                  }

                </div>


                {
                  metric.description &&
                  (
                    <p
                      className="
                        mt-0.5
                        truncate
                        text-[10px]
                        text-ink-faint
                      "
                    >
                      {
                        metric.description
                      }
                    </p>
                  )
                }

              </div>
            )
          }
        )
      }

    </div>
  )
}