'use client'

import {
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
} from 'lucide-react'

import {
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import {
  cn,
} from '@/utils'


export interface Column<T> {

  key: string

  header: string

  width?: string

  align?:
    | 'left'
    | 'right'

  sortable?: boolean

  render:
    (
      row: T
    ) => ReactNode
}


interface DataTableProps<T> {

  columns:
    Column<T>[]

  rows:
    T[]

  rowKey:
    (
      row: T
    ) => string

  onRowClick?:
    (
      row: T
    ) => void

  rowClassName?:
    (
      row: T
    ) => string

  selectable?: boolean

  selected?:
    Set<string>

  onSelectedChange?:
    (
      next: Set<string>
    ) => void

  sortKey?: string

  sortDir?:
    | 'asc'
    | 'desc'

  onSortChange?:
    (
      key: string,
      dir:
        | 'asc'
        | 'desc'
    ) => void

  actions?:
    (
      row: T
    ) => ReactNode

  loading?: boolean

  empty?: ReactNode

  footer?: ReactNode
}


export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  rowClassName,
  selectable = false,
  selected,
  onSelectedChange,
  sortKey,
  sortDir,
  onSortChange,
  actions,
  loading = false,
  empty,
  footer,
}: DataTableProps<T>) {

  const selection =
    selected ??
    new Set<string>()


  const allChecked =
    rows.length > 0 &&
    rows.every(
      (
        row
      ) =>
        selection.has(
          rowKey(row)
        )
    )


  function toggleAll() {

    if (
      !onSelectedChange
    ) {
      return
    }


    onSelectedChange(
      allChecked
        ? new Set()
        : new Set(
            rows.map(
              rowKey
            )
          )
    )
  }


  function toggleOne(
    id: string
  ) {

    if (
      !onSelectedChange
    ) {
      return
    }


    const next =
      new Set(
        selection
      )


    if (
      next.has(id)
    ) {

      next.delete(id)
    }
    else {

      next.add(id)
    }


    onSelectedChange(
      next
    )
  }


  function handleSort(
    key: string
  ) {

    if (
      !onSortChange
    ) {
      return
    }


    const nextDir =
      sortKey === key &&
      sortDir === 'asc'
        ? 'desc'
        : 'asc'


    onSortChange(
      key,
      nextDir
    )
  }


  function handleRowKey(
    event:
      KeyboardEvent<HTMLTableRowElement>,
    row: T
  ) {

    if (
      !onRowClick || event.target !== event.currentTarget
    ) {
      return
    }


    if (
      event.key ===
        'Enter' ||
      event.key ===
        ' '
    ) {

      event.preventDefault()

      onRowClick(row)
    }
  }


  if (
    !loading &&
    rows.length === 0 &&
    empty
  ) {

    return (
      <div className="bg-white">
        {empty}
      </div>
    )
  }


  return (
    <div
      className="
        w-full
        overflow-x-auto
        bg-white
      "
    >

      {
        selectable &&
        selection.size > 0 &&
        (
          <div
            className="
              flex h-11
              items-center gap-3
              border-b border-line
              bg-navy-50
              px-6
            "
          >

            <span
              className="
                tabular
                text-sm font-medium
                text-navy-900
              "
            >
              {selection.size}{' '}
              selecionado
              {
                selection.size > 1
                  ? 's'
                  : ''
              }
            </span>


            <button
              type="button"
              onClick={() =>
                onSelectedChange?.(
                  new Set()
                )
              }
              className="
                text-sm
                text-ink-muted
                underline
                underline-offset-2
                hover:text-ink
              "
            >
              Limpar seleção
            </button>

          </div>
        )
      }


      <table
        className="
          trz-r3-table
          w-full
          min-w-[980px]
        "
      >

        <thead>

          <tr>

            {
              selectable &&
              (
                <th className="w-10 px-4">

                  <input
                    type="checkbox"
                    checked={
                      allChecked
                    }
                    onChange={
                      toggleAll
                    }
                    aria-label="Selecionar todos"
                    className="
                      h-3.5 w-3.5
                      cursor-pointer
                      rounded-sm
                      accent-navy-900
                    "
                  />

                </th>
              )
            }


            {
              columns.map(
                (
                  column
                ) => {

                  const sorted =
                    sortKey ===
                    column.key


                  return (
                    <th
                      key={
                        column.key
                      }
                      className={cn(
                        column.align ===
                          'right'
                          ? 'text-right'
                          : 'text-left',
                        column.width
                      )}
                    >

                      {
                        column.sortable
                          ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSort(
                                    column.key
                                  )
                                }
                                className={cn(
                                  'inline-flex items-center gap-1 transition-colors hover:text-ink',
                                  column.align ===
                                    'right' &&
                                    'flex-row-reverse'
                                )}
                              >

                                {
                                  column.header
                                }


                                {
                                  sorted
                                    ? (
                                        sortDir ===
                                        'asc'
                                          ? (
                                              <ChevronUp
                                                className="h-3 w-3"
                                              />
                                            )
                                          : (
                                              <ChevronDown
                                                className="h-3 w-3"
                                              />
                                            )
                                      )
                                    : (
                                        <ChevronsUpDown
                                          className="
                                            h-3 w-3
                                            opacity-35
                                          "
                                        />
                                      )
                                }

                              </button>
                            )
                          : column.header
                      }

                    </th>
                  )
                }
              )
            }


            {
              actions &&
              (
                <th className="w-[104px]" />
              )
            }

          </tr>

        </thead>


        <tbody>

          {
            loading
              ? (
                  Array
                    .from({
                      length:
                        12,
                    })
                    .map(
                      (
                        _,
                        index
                      ) => (

                        <tr
                          key={
                            `loading-${index}`
                          }
                        >

                          {
                            selectable &&
                            (
                              <td />
                            )
                          }


                          {
                            columns.map(
                              (
                                column
                              ) => (

                                <td
                                  key={
                                    column.key
                                  }
                                >

                                  <div
                                    className="
                                      h-3 w-3/4
                                      animate-pulse
                                      rounded
                                      bg-line-soft
                                    "
                                  />

                                </td>
                              )
                            )
                          }


                          {
                            actions &&
                            <td />
                          }

                        </tr>
                      )
                    )
                )
              : (
                  rows.map(
                    (
                      row
                    ) => {

                      const id =
                        rowKey(row)

                      const checked =
                        selection.has(
                          id
                        )


                      return (
                        <tr
                          key={id}
                          data-selected={
                            checked
                          }
                          tabIndex={
                            onRowClick
                              ? 0
                              : undefined
                          }
                          onClick={
                            onRowClick
                              ? (event) => {
                                  if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea, label, [role="button"], [role="link"], [contenteditable="true"]')) return
                                  onRowClick(row)
                                }
                              : undefined
                          }
                          onKeyDown={
                            onRowClick
                              ? (
                                  event
                                ) =>
                                  handleRowKey(
                                    event,
                                    row
                                  )
                              : undefined
                          }
                          className={cn(
                            onRowClick &&
                              'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-700',
                            rowClassName?.(
                              row
                            )
                          )}
                        >

                          {
                            selectable &&
                            (
                              <td
                                className="px-4"
                                onClick={
                                  (
                                    event
                                  ) =>
                                    event
                                      .stopPropagation()
                                }
                              >

                                <input
                                  type="checkbox"
                                  checked={
                                    checked
                                  }
                                  onChange={() =>
                                    toggleOne(
                                      id
                                    )
                                  }
                                  aria-label={
                                    `Selecionar ${id}`
                                  }
                                  className="
                                    h-3.5 w-3.5
                                    cursor-pointer
                                    rounded-sm
                                    accent-navy-900
                                  "
                                />

                              </td>
                            )
                          }


                          {
                            columns.map(
                              (
                                column
                              ) => (

                                <td
                                  key={
                                    column.key
                                  }
                                  className={cn(
                                    column.align ===
                                      'right' &&
                                      'tabular text-right'
                                  )}
                                >
                                  {
                                    column.render(
                                      row
                                    )
                                  }
                                </td>
                              )
                            )
                          }


                          {
                            actions &&
                            (
                              <td>

                                <div
                                  onClick={
                                    (
                                      event
                                    ) =>
                                      event
                                        .stopPropagation()
                                  }
                                  className="
                                    flex items-center
                                    justify-end
                                    gap-0.5
                                  "
                                >
                                  {
                                    actions(
                                      row
                                    )
                                  }
                                </div>

                              </td>
                            )
                          }

                        </tr>
                      )
                    }
                  )
                )
          }

        </tbody>

      </table>


      {footer}

    </div>
  )
}