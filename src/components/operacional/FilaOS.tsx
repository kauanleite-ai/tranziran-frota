'use client'

import Link from 'next/link'
import { useState } from 'react'
import { FilaCarretas } from '@/components/operacional/FilaCarretas'
import type { OrdemOperacionalComProblema } from '@/lib/actions/setores-operacionais'
import { PRIORIDADES_CARRETAS } from '@/lib/carretas-impressao'
import { ETAPAS_OS, etapaOS, filtrarFilaOS } from '@/lib/fila-os'
import type { StatusOSDetalhe } from '@/types/os-operacional'

export function FilaOS({ ordens, rotaDetalhe, carretas = false, podeAprovar = false, solicitacoes = false }: {
  ordens: OrdemOperacionalComProblema[]
  rotaDetalhe: string
  carretas?: boolean
  podeAprovar?: boolean
  solicitacoes?: boolean
}) {
  const [placa, setPlaca] = useState('')
  const [status, setStatus] = useState(solicitacoes ? 'todas' : 'ativas')
  const resultado = filtrarFilaOS(ordens, placa, status)

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-lg border bg-white p-3">
        <label className="grid gap-1 text-sm font-medium">
          Buscar por placa
          <input className="min-h-11 rounded border px-3 text-base" value={placa}
            onChange={evento => setPlaca(evento.target.value)} autoCapitalize="characters" maxLength={12} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select aria-label="Status" className="min-h-11 rounded border px-3 text-base" value={status}
            onChange={evento => setStatus(evento.target.value)}>
            <option value="todas">Todas</option>
            <option value="ativas">Em aberto</option>
            {Object.entries(ETAPAS_OS).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
          </select>
        </label>
      </div>

      {resultado.length === 0 ? (
        <p role="status" className="rounded-lg border bg-white p-4">
          {ordens.length ? 'Nenhuma OS corresponde aos filtros.' : 'Nenhuma OS encontrada.'}
        </p>
      ) : carretas ? <FilaCarretas ordens={resultado} podeGerir={podeAprovar} mobile /> : (
        <ul className="space-y-3">
          {resultado.map(ordem => (
            <li key={ordem.id} className="rounded-lg border bg-white">
              <Link className="block min-h-11 space-y-1 p-4" href={`${rotaDetalhe}/${ordem.id}`}>
                <p className="font-semibold">{ordem.veiculo?.placa ?? 'Placa indisponível'} · OS #{ordem.numero}</p>
                <p className="break-words text-sm">{ordem.problema}</p>
                {solicitacoes && <p className="text-sm">{ordem.modulo?.nome ?? 'Setor indisponível'}</p>}
                <p className="text-sm">{PRIORIDADES_CARRETAS[ordem.prioridade]} · {ETAPAS_OS[etapaOS(ordem) as StatusOSDetalhe]}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
