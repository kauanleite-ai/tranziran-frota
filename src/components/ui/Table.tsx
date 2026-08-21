import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/utils'

interface Column<T> {
  key: string
  label: string
  className?: string
  render?: (row: T) => ReactNode
}

interface TableProps<T> {
  columns: Column<T>[]
  data: T[]
  emptyIcon?: LucideIcon
  emptyTitle?: string
  emptyDescription?: string
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
}

export function Table<T>({
  columns,
  data,
  emptyIcon: EmptyIcon,
  emptyTitle = 'Nenhum registro encontrado',
  emptyDescription,
  rowKey,
  onRowClick,
}: TableProps<T>) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-sm">
        <thead className="bg-surface-subtle">
          <tr className="h-9 border-b border-line">
            {columns.map((column) => (
              <th
                key={column.key}
                className={cn(
                  'whitespace-nowrap px-3 text-left text-[10px] font-semibold uppercase tracking-[0.055em] text-ink-muted',
                  column.className
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>
                <div className="flex min-h-[180px] flex-col items-center justify-center px-6 py-10 text-center">
                  {EmptyIcon && (
                    <EmptyIcon
                      className="mb-3 h-7 w-7 text-ink-faint"
                      strokeWidth={1.5}
                    />
                  )}

                  <p className="text-sm font-medium text-ink-secondary">
                    {emptyTitle}
                  </p>

                  {emptyDescription && (
                    <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
                      {emptyDescription}
                    </p>
                  )}
                </div>
              </td>
            </tr>
          ) : (
            data.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={() => onRowClick?.(row)}
                className={cn(
                  'h-row border-b border-line-soft bg-white transition-colors last:border-b-0 hover:bg-surface-subtle',
                  onRowClick && 'cursor-pointer'
                )}
              >
                {columns.map((column) => {
                  const registro = row as unknown as Record<string, unknown>

                  return (
                    <td
                      key={column.key}
                      className={cn(
                        'h-11 px-3 py-1.5 align-middle text-[12px] text-ink-secondary',
                        column.className
                      )}
                    >
                      {column.render
                        ? column.render(row)
                        : String(registro[column.key] ?? '—')}
                    </td>
                  )
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}