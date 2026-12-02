'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { alterarPrioridadeCarretas } from '@/lib/actions/carretas'
import { type OrdemOperacionalComProblema } from '@/lib/actions/setores-operacionais'
import { ETAPAS_OS, etapaOS } from '@/lib/fila-os'
import type { StatusOSDetalhe } from '@/types/os-operacional'
import {
  abrirImpressaoCarretas,
  documentosCarretas,
  ordenarOrdensCarretas,
  ordemCarretasAberta,
  PRIORIDADES_CARRETAS,
} from '@/lib/carretas-impressao'

export function FilaCarretas({ ordens, podeGerir, mobile = false }: {
  ordens: OrdemOperacionalComProblema[]
  podeGerir: boolean
  mobile?: boolean
}) {
  const [selecao, setSelecao] = useState<Set<string>>(new Set())
  const [mostrarDocumentos, setMostrarDocumentos] = useState(false)
  const [erro, setErro] = useState('')
  const [alterando, iniciarAlteracao] = useTransition()
  const abertas = ordens.filter(ordemCarretasAberta)
  const visiveis = mobile ? ordens : abertas
  const placas = [...new Set(visiveis.map(ordem => ordem.veiculo?.placa ?? ''))].sort()
  const documentos = documentosCarretas(abertas, selecao)

  function selecionar(ids: string[], marcar: boolean) {
    setSelecao(anterior => {
      const atual = new Set(anterior)
      for (const id of ids) {
        if (marcar) atual.add(id)
        else atual.delete(id)
      }
      return atual
    })
    setMostrarDocumentos(false)
  }

  function imprimir(documento: (typeof documentos)[number]) {
    setErro(abrirImpressaoCarretas(documento) ? '' : 'Permita pop-ups para abrir a impressão.')
  }

  function atualizarPrioridade(id: string, prioridade: string) {
    setErro('')
    iniciarAlteracao(async () => {
      const resultado = await alterarPrioridadeCarretas(id, prioridade)
      if (resultado.erro) setErro(resultado.erro)
    })
  }

  return (
    <div className="space-y-5">
      {visiveis.length === 0 && <p>{mobile ? 'Nenhuma OS encontrada.' : 'Nenhuma OS em aberto.'}</p>}
      {erro && <p role="alert" className="text-red-700">{erro}</p>}
      {podeGerir && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded border px-3 py-2 disabled:opacity-50"
            disabled={documentos.length === 0 || alterando}
            onClick={() => {
              if (documentos.length === 1) imprimir(documentos[0])
              else setMostrarDocumentos(true)
            }}
          >
            Imprimir seleção por placa
          </button>
          {mostrarDocumentos && documentos.map(documento => (
            <button type="button" className="rounded border px-3 py-2" key={documento.placa} onClick={() => imprimir(documento)}>
              Imprimir {documento.placa}
            </button>
          ))}
        </div>
      )}
      {placas.map(placa => {
        const fila = ordenarOrdensCarretas(visiveis.filter(ordem => (ordem.veiculo?.placa ?? '') === placa))
        const ids = fila.filter(ordemCarretasAberta).map(ordem => ordem.id)
        return (
          <section key={placa} aria-label={placa || 'OS sem placa disponível'} className="space-y-2">
            <h2 className="text-lg font-semibold">{placa || 'Placa indisponível'}</h2>
            {podeGerir && placa && ids.length > 0 && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={ids.every(id => selecao.has(id))} onChange={event => selecionar(ids, event.target.checked)} />
                Selecionar todas as OS de {placa}
              </label>
            )}
            <ul className="divide-y rounded border">
              {fila.map(ordem => (
                <li key={ordem.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  {podeGerir && placa && ordemCarretasAberta(ordem) && (
                    <input
                      type="checkbox"
                      aria-label={`Selecionar OS #${ordem.numero}`}
                      checked={selecao.has(ordem.id)}
                      onChange={event => selecionar([ordem.id], event.target.checked)}
                    />
                  )}
                  <Link href={`${mobile ? '/mobile/carretas' : ''}/os/${ordem.id}`} className={mobile ? 'flex min-h-11 w-full items-center font-semibold text-navy-700' : 'font-semibold text-navy-700 hover:underline'}>OS #{ordem.numero}</Link>
                  <span className={mobile ? 'w-full break-words' : 'grow'}>{ordem.problema}</span>
                  {mobile && <span className="text-sm font-medium">{ETAPAS_OS[etapaOS(ordem) as StatusOSDetalhe]}</span>}
                  {podeGerir && ordemCarretasAberta(ordem) ? (
                    <select
                      aria-label={`Prioridade da OS #${ordem.numero}`}
                      className={mobile ? 'min-h-11 rounded border px-2' : 'rounded border px-2 py-1'}
                      value={ordem.prioridade}
                      disabled={alterando}
                      onChange={event => atualizarPrioridade(ordem.id, event.target.value)}
                    >
                      {Object.entries(PRIORIDADES_CARRETAS).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
                    </select>
                  ) : <span>{PRIORIDADES_CARRETAS[ordem.prioridade]}</span>}
                  {podeGerir && placa && ordemCarretasAberta(ordem) && (
                    <button type="button" className={mobile ? 'min-h-11 rounded border px-2' : 'rounded border px-2 py-1'} disabled={alterando} onClick={() => imprimir({ placa, ordens: [ordem] })}>
                      Imprimir OS individual
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {ordens.some(ordem => !ordemCarretasAberta(ordem)) && (
        <details className="rounded border p-3">
          <summary>Ordens encerradas</summary>
          <ul className="mt-2 space-y-2">
            {ordens.filter(ordem => !ordemCarretasAberta(ordem)).map(ordem => (
              <li key={ordem.id}>
                <Link href={`/os/${ordem.id}`} className="text-navy-700 hover:underline">
                  OS #{ordem.numero} · {ordem.veiculo?.placa} · {ordem.problema}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
