'use client'

import {
  X,
} from 'lucide-react'


export function FilterChip({
  label,
  onRemove,
}: {
  label: string
  onRemove: () => void
}) {

  return (
    <span
      className="
        inline-flex h-8
        items-center gap-1.5
        rounded-full
        border border-line-strong
        bg-surface-subtle
        pl-3 pr-2
        text-xs
        text-ink-secondary
      "
    >

      {label}


      <button
        type="button"
        onClick={onRemove}
        aria-label={
          `Remover filtro ${label}`
        }
        className="
          rounded-full p-0.5
          text-ink-faint
          transition-colors
          hover:bg-line
          hover:text-ink
        "
      >
        <X
          className="h-3 w-3"
          strokeWidth={2}
        />
      </button>

    </span>
  )
}