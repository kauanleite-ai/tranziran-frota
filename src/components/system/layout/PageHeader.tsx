import {
  type ReactNode,
} from 'react'


export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {

  return (
    <div
      className="
        flex items-start
        justify-between gap-4
        border-b border-line
        bg-white
        px-6 py-5
      "
    >

      <div>

        <h1
          className="
            text-2xl
            font-semibold
            tracking-tight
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
                text-sm
                text-ink-muted
              "
            >
              {subtitle}
            </p>
          )
        }

      </div>


      {
        actions &&
        (
          <div
            className="
              flex shrink-0
              items-center gap-2
            "
          >
            {actions}
          </div>
        )
      }

    </div>
  )
}