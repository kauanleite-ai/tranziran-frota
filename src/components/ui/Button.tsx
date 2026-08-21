import {
  forwardRef,
  type ButtonHTMLAttributes,
} from 'react'

import { Loader2 } from 'lucide-react'
import { cn } from '@/utils'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
}

const variants = {
  primary:
    'border border-navy-900 bg-navy-900 text-white hover:border-navy-800 hover:bg-navy-800',

  secondary:
    'border border-line-strong bg-white text-ink-secondary hover:bg-surface-subtle',

  outline:
    'border border-line-strong bg-white text-ink-secondary hover:bg-surface-subtle',

  ghost:
    'border border-transparent bg-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink',

  danger:
    'border border-line-strong bg-white text-state-danger hover:border-state-danger/30 hover:bg-state-danger-bg',
}

const sizes = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3.5 text-sm',
  lg: 'h-10 px-4 text-sm',
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      loading,
      children,
      disabled,
      ...props
    },
    ref
  ) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[6px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && (
        <Loader2
          className="h-3.5 w-3.5 animate-spin"
          strokeWidth={1.75}
        />
      )}

      {children}
    </button>
  )
)

Button.displayName = 'Button'

export { Button }