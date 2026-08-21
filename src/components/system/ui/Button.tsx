import {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'

import { cn } from '@/utils'


type Variant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'


type Size =
  | 'sm'
  | 'md'
  | 'touch'


export interface SystemButtonProps
extends
  ButtonHTMLAttributes<HTMLButtonElement> {

  variant?: Variant

  size?: Size

  icon?: ReactNode

  loading?: boolean
}


const VARIANT:
Record<
  Variant,
  string
> = {

  primary:
    'border border-navy-900 bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-900',

  secondary:
    'border border-line-strong bg-white text-ink-secondary hover:bg-surface-subtle',

  ghost:
    'border border-transparent bg-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink',

  danger:
    'border border-line-strong bg-white text-state-danger hover:border-state-danger/30 hover:bg-state-danger-bg',
}


const SIZE:
Record<
  Size,
  string
> = {

  sm:
    'h-8 px-2.5 text-xs gap-1.5',

  md:
    'h-9 px-3.5 text-sm gap-2',

  touch:
    'min-h-touch px-4 text-base gap-2',
}


export const Button =
  forwardRef<
    HTMLButtonElement,
    SystemButtonProps
  >(
    (
      {
        variant = 'secondary',
        size = 'md',
        icon,
        loading = false,
        className,
        children,
        disabled,
        ...props
      },
      ref
    ) => {

      return (
        <button
          ref={ref}
          disabled={
            disabled ||
            loading
          }
          className={cn(
            'inline-flex items-center justify-center rounded-[6px] font-medium',
            'whitespace-nowrap transition-colors duration-150',
            'disabled:pointer-events-none disabled:opacity-50',
            VARIANT[variant],
            SIZE[size],
            className
          )}
          {...props}
        >
          {
            loading &&
            (
              <span
                className="
                  h-3.5 w-3.5
                  animate-spin
                  rounded-full
                  border-2
                  border-current
                  border-r-transparent
                "
                aria-hidden
              />
            )
          }

          {
            !loading &&
            icon
          }

          {children}
        </button>
      )
    }
  )


Button.displayName =
  'SystemButton'