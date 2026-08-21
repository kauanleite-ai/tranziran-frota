'use client'

import { cn } from '@/utils'


export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}) {

  const totalPages =
    Math.max(
      1,
      Math.ceil(
        total /
        pageSize
      )
    )


  const from =
    total === 0
      ? 0
      : (
          page - 1
        ) *
          pageSize +
        1


  const to =
    Math.min(
      page *
        pageSize,
      total
    )


  const pages:
    Array<
      number |
      'gap'
    > =
    []


  for (
    let index = 1;
    index <= totalPages;
    index += 1
  ) {

    const pertoAtual =
      Math.abs(
        index -
        page
      ) <= 1

    const nasPontas =
      index <= 2 ||
      index === totalPages


    if (
      pertoAtual ||
      nasPontas
    ) {

      pages.push(index)
    }
    else if (
      pages[
        pages.length - 1
      ] !== 'gap'
    ) {

      pages.push('gap')
    }
  }


  return (
    <div
      className="
        flex min-h-12
        items-center justify-between
        border-t border-line
        bg-white px-6
      "
    >

      <p
        className="
          tabular
          text-sm
          text-ink-muted
        "
      >
        Mostrando {from}–{to} de{' '}
        {
          total.toLocaleString(
            'pt-BR'
          )
        }
      </p>


      <div className="flex items-center gap-1">

        <button
          type="button"
          onClick={() =>
            onPageChange(
              page - 1
            )
          }
          disabled={
            page === 1
          }
          className="
            h-8 rounded-[6px]
            px-2.5
            text-sm text-ink-muted
            transition-colors
            hover:bg-surface-subtle
            hover:text-ink
            disabled:pointer-events-none
            disabled:opacity-40
          "
        >
          Anterior
        </button>


        {
          pages.map(
            (
              item,
              index
            ) => {

              if (
                item === 'gap'
              ) {

                return (
                  <span
                    key={
                      `gap-${index}`
                    }
                    className="
                      px-1.5
                      text-sm
                      text-ink-faint
                    "
                  >
                    …
                  </span>
                )
              }


              const active =
                item === page


              return (
                <button
                  type="button"
                  key={item}
                  onClick={() =>
                    onPageChange(
                      item
                    )
                  }
                  aria-current={
                    active
                      ? 'page'
                      : undefined
                  }
                  className={cn(
                    'tabular h-8 min-w-8 rounded-[6px] px-2 text-sm transition-colors',
                    active
                      ? 'bg-navy-900 font-medium text-white'
                      : 'border border-line-strong bg-white text-ink-secondary hover:bg-surface-subtle'
                  )}
                >
                  {item}
                </button>
              )
            }
          )
        }


        <button
          type="button"
          onClick={() =>
            onPageChange(
              page + 1
            )
          }
          disabled={
            page === totalPages
          }
          className="
            h-8 rounded-[6px]
            px-2.5
            text-sm text-ink-muted
            transition-colors
            hover:bg-surface-subtle
            hover:text-ink
            disabled:pointer-events-none
            disabled:opacity-40
          "
        >
          Próxima
        </button>

      </div>

    </div>
  )
}