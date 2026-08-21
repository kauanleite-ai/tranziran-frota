'use client'

import {
  Search,
} from 'lucide-react'

import {
  type ReactNode,
} from 'react'

import {
  FilterChip,
} from '@/components/system/ui/FilterChip'


export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Buscar...',
  filters,
  chips,
  resultCount,
}: {
  searchValue: string
  onSearchChange: (value: string) => void
  searchPlaceholder?: string
  filters?: ReactNode
  chips?: Array<{
    label: string
    onRemove: () => void
  }>
  resultCount?: number
}) {

  return (
    <div
      className="
        flex min-h-[52px]
        flex-wrap
        items-center gap-2
        border-b border-line
        bg-white
        px-6 py-2
      "
    >

      <div className="relative w-80 max-w-full">

        <Search
          className="
            pointer-events-none
            absolute left-3 top-1/2
            h-4 w-4
            -translate-y-1/2
            text-ink-faint
          "
          strokeWidth={1.75}
        />


        <input
          type="search"
          value={searchValue}
          onChange={
            (event) =>
              onSearchChange(
                event.target.value
              )
          }
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="
            h-9 w-full
            rounded-[6px]
            border border-line-strong
            bg-white
            pl-9 pr-3
            text-sm text-ink
            placeholder:text-ink-faint
            focus:border-navy-700
            focus:outline-none
            focus:ring-2
            focus:ring-navy-700/20
          "
        />

      </div>


      {filters}


      {
        chips?.map(
          (chip) => (
            <FilterChip
              key={chip.label}
              label={chip.label}
              onRemove={
                chip.onRemove
              }
            />
          )
        )
      }


      {
        typeof resultCount ===
          'number' &&
        (
          <span
            className="
              tabular ml-auto
              text-xs
              text-ink-muted
            "
          >
            {
              resultCount
                .toLocaleString(
                  'pt-BR'
                )
            }{' '}
            resultados
          </span>
        )
      }

    </div>
  )
}