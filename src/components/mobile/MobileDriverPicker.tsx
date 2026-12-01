'use client'

import { Search, UserRound, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import { searchMobileDrivers } from '@/lib/mobile-driver-selection'

type Driver = {
  id: string
  nome: string
  matricula: string
}

export function MobileDriverPicker({
  drivers,
  value,
  onChange,
}: {
  drivers: Driver[]
  value: string
  onChange: (driverId: string) => void
}) {
  const [search, setSearch] = useState('')
  const selected = drivers.find((driver) => driver.id === value) ?? null
  const results = useMemo(
    () => searchMobileDrivers(drivers, search).slice(0, 20),
    [drivers, search]
  )

  return (
    <div>
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
        <UserRound className="h-3.5 w-3.5" strokeWidth={1.75} />
        Motorista
      </span>

      {selected && (
        <div className="mb-2 flex items-center gap-3 rounded-[8px] border border-navy-100 bg-navy-50 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{selected.nome}</p>
            <p className="text-[11px] text-ink-muted">Matrícula {selected.matricula}</p>
          </div>
          <button
            type="button"
            aria-label="Remover motorista selecionado"
            onClick={() => onChange('')}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-muted active:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por nome ou matrícula"
          className="min-h-touch w-full rounded-[8px] border border-line-strong bg-white pl-9 pr-3 text-base text-ink outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/10"
        />
      </label>

      <p className="mt-1.5 text-[10px] text-ink-faint">
        {drivers.length} motorista(s) ativo(s) disponível(is)
      </p>

      {(search || !selected) && (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-[8px] border border-line bg-white">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-ink-muted">
              Nenhum motorista encontrado.
            </p>
          ) : (
            results.map((driver) => (
              <button
                key={driver.id}
                type="button"
                onClick={() => {
                  onChange(driver.id)
                  setSearch('')
                }}
                className="block w-full border-b border-line-soft px-3 py-2.5 text-left last:border-b-0 active:bg-surface-subtle"
              >
                <span className="block text-sm font-medium text-ink">{driver.nome}</span>
                <span className="block text-[11px] text-ink-muted">Matrícula {driver.matricula}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
