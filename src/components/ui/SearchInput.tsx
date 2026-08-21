'use client'

import { Search, X } from 'lucide-react'
import { cn } from '@/utils'

interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Buscar...',
  className,
}: SearchInputProps) {
  return (
    <div className={cn('relative', className)}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
        strokeWidth={1.75}
      />

      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-[6px] border border-line-strong bg-white pl-9 pr-9 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-ink-faint focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
      />

      {value && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => onChange('')}
          className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-[5px] text-ink-faint transition-colors hover:bg-surface-muted hover:text-ink"
        >
          <X
            className="h-3.5 w-3.5"
            strokeWidth={1.75}
          />
        </button>
      )}
    </div>
  )
}