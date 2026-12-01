'use client'
import { useState } from 'react'
import { executarSincronizacaoQuestar } from '@/lib/actions/telemetria-questar'

type Resultado = Awaited<ReturnType<typeof executarSincronizacaoQuestar>>

export function TelemetriaQuestarPainel() {
  const [busy, setBusy] = useState(false)
  const [data, setData] = useState<Resultado | null>(null)
  const [error, setError] = useState('')
  const [wasApplied, setWasApplied] = useState(false)

  async function execute(dryRun: boolean) {
    setBusy(true); setError('')
    try {
      const response = await executarSincronizacaoQuestar(dryRun)
      setData(response)
      setWasApplied(!dryRun)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao consultar Questar.') }
    finally { setBusy(false) }
  }

  return <div className="space-y-5 p-6">
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-semibold text-slate-900">Questar / Traffilog — Odômetro</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        A prévia consulta a Questar sem gravar dados. Após confirmar a unidade do last_mileage
        e as credenciais no servidor, a sincronização identifica veículos por placa única,
        registra a leitura original e atualiza o KM quando não houver regressão.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={() => execute(true)} disabled={busy}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50">
          {busy ? 'Consultando…' : 'Consultar prévia (sem gravar)'}
        </button>
        <button type="button" onClick={() => execute(false)} disabled={busy || !data?.unidadeConfirmada}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? 'Sincronizando…' : 'Sincronizar KM'}
        </button>
      </div>
      {!data?.unidadeConfirmada && <p className="mt-3 text-xs text-amber-700">
        Gravação bloqueada até configurar QUESTAR_MILEAGE_UNIT como km ou meters após validar o valor original.
      </p>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </div>
    {data && <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-slate-900">{wasApplied ? 'Sincronização executada' : 'Prévia da integração'}</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {[
          ['Recebidos da Questar', data.totalQuestar],
          ['Elegíveis', data.candidatos],
          ['Gravados nesta execução', data.gravados],
          ['Sem veículo correspondente', data.semCorrespondencia],
          ['Inválidos/desatualizados', data.leiturasInvalidas],
          ['Regressivos/ambíguos', data.regressivos + data.placasAmbiguas],
        ].map(([label, value]) => <div key={label} className="rounded-lg border border-slate-200 px-3 py-3">
          <p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
        </div>)}
      </div>
      <h4 className="mt-6 text-sm font-semibold">Amostra de retorno ({data.amostra.length})</h4>
      <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs">
        <thead className="bg-slate-50"><tr>{['Placa', 'Leitura original', 'KM normalizado', 'Data da fonte', 'Situação'].map(x => <th key={x} className="p-2">{x}</th>)}</tr></thead>
        <tbody>{data.amostra.map((item, i) => <tr key={`${item.placa}-${i}`} className="border-t border-slate-100">
          <td className="p-2">{item.placa}</td><td className="p-2">{item.valorOriginal ?? '—'}</td>
          <td className="p-2">{item.km?.toLocaleString('pt-BR') ?? '—'}</td>
          <td className="p-2">{item.data ?? '—'}</td><td className="p-2">{item.motivo}</td>
        </tr>)}</tbody>
      </table></div>
    </div>}
  </div>
}
