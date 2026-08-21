import Link from 'next/link'

import {
  ChevronLeft,
} from 'lucide-react'


interface MobileHeaderProps {

  title:
    string

  subtitle?:
    string

  backHref?:
    string

  rightSlot?:
    React.ReactNode
}


export function MobileHeader({
  title,
  subtitle,
  backHref,
  rightSlot,
}: MobileHeaderProps) {

  return (
    <header
      className="
        sticky top-0
        z-30
        border-b border-line
        bg-white
        px-4
        pb-3
        pt-[max(12px,env(safe-area-inset-top))]
      "
    >

      <div
        className="
          flex min-h-11
          items-center
          gap-3
        "
      >

        {
          backHref &&
          (
            <Link
              href={
                backHref
              }
              aria-label="Voltar"
              className="
                grid h-11 w-11
                shrink-0
                place-items-center
                rounded-[8px]
                border border-line
                bg-white
                text-ink-secondary
                transition-colors
                active:bg-surface-muted
              "
            >
              <ChevronLeft
                className="h-5 w-5"
                strokeWidth={1.75}
              />
            </Link>
          )
        }


        <div
          className="
            min-w-0
            flex-1
          "
        >

          <h1
            className="
              truncate
              text-base
              font-semibold
              tracking-[-0.02em]
              text-ink
            "
          >
            {title}
          </h1>


          {
            subtitle &&
            (
              <p
                className="
                  mt-0.5
                  truncate
                  text-xs
                  text-ink-muted
                "
              >
                {subtitle}
              </p>
            )
          }

        </div>


        {
          rightSlot &&
          (
            <div className="shrink-0">
              {rightSlot}
            </div>
          )
        }

      </div>

    </header>
  )
}