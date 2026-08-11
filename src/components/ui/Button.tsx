import {
  ButtonHTMLAttributes,
  forwardRef,
} from 'react'
import { cn } from '@/utils'

interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'primary'
    | 'secondary'
    | 'ghost'
    | 'danger'
    | 'outline'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
}

const Button = forwardRef<
  HTMLButtonElement,
  ButtonProps
>(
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
  ) => {
    const variants = {
      primary: 'trz-btn-primary',
      secondary: 'trz-btn-secondary',
      ghost: 'trz-btn-ghost',
      danger: 'trz-btn-danger',
      outline: 'trz-btn-outline',
    }

    const sizes = {
      sm: 'min-h-7 px-2 text-[10px]',
      md: '',
      lg: 'min-h-9 px-4 text-xs',
    }

    return (
      <button
        ref={ref}
        className={cn(
          'trz-btn',
          variants[variant],
          sizes[size],
          className
        )}
        disabled={disabled || loading}
        {...props}
      >
        {loading && (
          <svg
            className="h-3.5 w-3.5 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />

            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
        )}

        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'

export { Button }