'use client'

import {
  forwardRef,
  useId,
  type SelectHTMLAttributes,
} from 'react'

import {
  ChevronDown,
} from 'lucide-react'

import { cn } from '@/utils'


export interface SystemSelectProps
extends
  SelectHTMLAttributes<HTMLSelectElement> {

  label?: string
}


export const Select =
  forwardRef<
    HTMLSelectElement,
    SystemSelectProps
  >(
    (
      {
        label,
        className,
        children,
        id,
        ...props
      },
      ref
    ) => {

      const autoId =
        useId()

      const selectId =
        id ??
        autoId


      return (
        <div className="w-full">

          {
            label &&
            (
              <label
                htmlFor={selectId}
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

            <select
              ref={ref}
              id={selectId}
              className={cn(
                'h-9 w-full appearance-none rounded-[6px]',
                'border border-line-strong bg-white',
                'pl-3 pr-8 text-sm text-ink-secondary',
                'transition-colors duration-150',
                'focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20',
                className
              )}
              {...props}
            >
              {children}
            </select>


            <ChevronDown
              className="
                pointer-events-none
                absolute right-2.5 top-1/2
                h-4 w-4
                -translate-y-1/2
                text-ink-faint
              "
              strokeWidth={1.75}
            />

          </div>

        </div>
      )
    }
  )


Select.displayName =
  'SystemSelect'