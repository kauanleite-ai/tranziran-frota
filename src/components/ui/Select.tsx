import {
  forwardRef,
  type SelectHTMLAttributes,
} from 'react'

import { ChevronDown } from 'lucide-react'
import { cn } from '@/utils'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  hint?: string
  placeholder?: string
  options: {
    value: string
    label: string
  }[]
}

const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      label,
      error,
      hint,
      placeholder,
      options,
      id,
      ...props
    },
    ref
  ) => {
    const selectId =
      id ||
      label
        ?.toLowerCase()
        .replace(/\s+/g, '-')

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="text-xs font-medium text-ink-secondary"
          >
            {label}

            {props.required && (
              <span className="ml-0.5 text-state-danger">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            className={cn(
              'h-9 w-full appearance-none rounded-[6px] border bg-white pl-3 pr-8 text-sm text-ink-secondary outline-none transition-colors disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-faint focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15',
              error
                ? 'border-state-danger'
                : 'border-line-strong hover:border-ink-faint',
              className
            )}
            {...props}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}

            {options.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>

          <ChevronDown
            className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.75}
          />
        </div>

        {error && (
          <p className="text-xs text-state-danger">
            {error}
          </p>
        )}

        {hint && !error && (
          <p className="text-xs text-ink-muted">
            {hint}
          </p>
        )}
      </div>
    )
  }
)

Select.displayName = 'Select'

export { Select }