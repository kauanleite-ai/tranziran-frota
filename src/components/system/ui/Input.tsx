'use client'

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'

import { cn } from '@/utils'


export interface SystemInputProps
extends
  InputHTMLAttributes<HTMLInputElement> {

  label?: string

  hint?: string

  error?: string

  leading?: ReactNode

  trailing?: ReactNode
}


export const Input =
  forwardRef<
    HTMLInputElement,
    SystemInputProps
  >(
    (
      {
        label,
        hint,
        error,
        leading,
        trailing,
        className,
        id,
        ...props
      },
      ref
    ) => {

      const autoId =
        useId()

      const inputId =
        id ??
        autoId


      return (
        <div className="w-full">

          {
            label &&
            (
              <label
                htmlFor={inputId}
                className="
                  mb-1.5 block
                  text-sm font-medium
                  text-ink-secondary
                "
              >
                {label}
              </label>
            )
          }


          <div className="relative">

            {
              leading &&
              (
                <span
                  className="
                    pointer-events-none
                    absolute left-3 top-1/2
                    -translate-y-1/2
                    text-ink-faint
                  "
                >
                  {leading}
                </span>
              )
            }


            <input
              ref={ref}
              id={inputId}
              aria-invalid={
                Boolean(error)
              }
              className={cn(
                'h-11 w-full rounded-[6px] border bg-white',
                'text-sm text-ink placeholder:text-ink-faint',
                'transition-colors duration-150',
                'focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20',
                error
                  ? 'border-state-danger'
                  : 'border-line-strong',
                leading
                  ? 'pl-9'
                  : 'pl-3',
                trailing
                  ? 'pr-9'
                  : 'pr-3',
                className
              )}
              {...props}
            />


            {
              trailing &&
              (
                <span
                  className="
                    absolute right-3 top-1/2
                    -translate-y-1/2
                    text-ink-faint
                  "
                >
                  {trailing}
                </span>
              )
            }

          </div>


          {
            (
              hint ||
              error
            ) &&
            (
              <p
                className={cn(
                  'mt-1.5 text-xs',
                  error
                    ? 'text-state-danger'
                    : 'text-ink-muted'
                )}
              >
                {
                  error ??
                  hint
                }
              </p>
            )
          }

        </div>
      )
    }
  )


Input.displayName =
  'SystemInput'