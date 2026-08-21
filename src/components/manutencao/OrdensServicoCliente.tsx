'use client'

import {
  useMemo,
  useState,
} from 'react'

import {
  Search,
  Wrench,
} from 'lucide-react'

import type {
  OrdemServicoResumo,
  PrioridadeOS,
  StatusOS,
} from '@/types/manutencao'

interface Props {
  ordens:
    OrdemServicoResumo[]
}

const STATUS_LABEL:
Record<StatusOS, string> = {
  aberta:
    'Pendente',

  triagem:
    'Em análise',

  em_execucao:
    'Em manutenção',

  aguardando_peca:
    'Aguardando peça',

  aguardando_terceiro:
    'Aguardando terceiro',

  aguardando_validacao:
    'Aguardando validação',

  concluida:
    'Concluída',

  cancelada:
    'Cancelada',
}

const PRIORIDADE_LABEL:
Record<PrioridadeOS, string> = {
  baixa:
    'Baixa',

  media:
    'Média',

  alta:
    'Alta',

  critica:
    'Crítica',
}

const STATUS_CLASS:
Record<StatusOS, string> = {
  aberta:
    'bg-amber-50 text-amber-700 ring-amber-600/20',

  triagem:
    'bg-blue-50 text-blue-700 ring-blue-600/20',

  em_execucao:
    'bg-indigo-50 text-indigo-700 ring-indigo-600/20',

  aguardando_peca:
    'bg-orange-50 text-orange-700 ring-orange-600/20',

  aguardando_terceiro:
    'bg-orange-50 text-orange-700 ring-orange-600/20',

  aguardando_validacao:
    'bg-purple-50 text-purple-700 ring-purple-600/20',

  concluida:
    'bg-emerald-50 text-emerald-700 ring-emerald-600/20',

  cancelada:
    'bg-slate-100 text-slate-600 ring-slate-500/20',
}

const PRIORIDADE_CLASS:
Record<PrioridadeOS, string> = {
  baixa:
    'text-slate-600',

  media:
    'text-blue-700',

  alta:
    'font-semibold text-orange-700',

  critica:
    'font-semibold text-red-700',
}

function formatarDataHora(
  valor: string | null
) {
  if (!valor) {
    return '—'
  }

  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone:
        'America/Sao_Paulo',
    }
  ).format(
    new Date(valor)
  )
}

export function OrdensServicoCliente({
  ordens,
}: Props) {
  const [
    busca,
    setBusca,
  ] =
    useState('')

  const [
    status,
    setStatus,
  ] =
    useState('todos')

  const [
    prioridade,
    setPrioridade,
  ] =
    useState('todas')

  const filtradas =
    useMemo(() => {
      const termo =
        busca
          .trim()
          .toLowerCase()

      return ordens.filter(
        (ordem) => {
          const bateBusca =
            !termo ||
            String(
              ordem.numero
            ).includes(
              termo
            ) ||
            ordem.titulo
              .toLowerCase()
              .includes(
                termo
              ) ||
            (
              ordem.veiculo
                ?.placa ?? ''
            )
              .toLowerCase()
              .includes(
                termo
              ) ||
            (
              ordem.veiculo
                ?.codigo_frota ??
              ''
            )
              .toLowerCase()
              .includes(
                termo
              )

          const bateStatus =
            status ===
              'todos' ||
            ordem.status ===
              status

          const batePrioridade =
            prioridade ===
              'todas' ||
            ordem.prioridade ===
              prioridade

          return (
            bateBusca &&
            bateStatus &&
            batePrioridade
          )
        }
      )
    }, [
      busca,
      ordens,
      prioridade,
      status,
    ])

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 lg:grid-cols-[1fr_220px_200px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <input
              value={busca}
              onChange={(
                event
              ) =>
                setBusca(
                  event
                    .target
                    .value
                )
              }
              placeholder="Buscar por OS, placa, frota ou serviço..."
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            value={status}
            onChange={(
              event
            ) =>
              setStatus(
                event
                  .target
                  .value
              )
            }
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          >
            <option value="todos">
              Todos os status
            </option>

            {(
              Object.entries(
                STATUS_LABEL
              ) as Array<
                [
                  StatusOS,
                  string,
                ]
              >
            ).map(
              ([
                valor,
                label,
              ]) => (
                <option
                  key={valor}
                  value={valor}
                >
                  {label}
                </option>
              )
            )}
          </select>

          <select
            value={
              prioridade
            }
            onChange={(
              event
            ) =>
              setPrioridade(
                event
                  .target
                  .value
              )
            }
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          >
            <option value="todas">
              Todas as prioridades
            </option>

            {(
              Object.entries(
                PRIORIDADE_LABEL
              ) as Array<
                [
                  PrioridadeOS,
                  string,
                ]
              >
            ).map(
              ([
                valor,
                label,
              ]) => (
                <option
                  key={valor}
                  value={valor}
                >
                  {label}
                </option>
              )
            )}
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500">
            {
              filtradas.length
            }{' '}
            Ordem(ns) de Serviço
          </p>

          {(
            busca ||
            status !==
              'todos' ||
            prioridade !==
              'todas'
          ) && (
            <button
              type="button"
              onClick={() => {
                setBusca('')
                setStatus(
                  'todos'
                )
                setPrioridade(
                  'todas'
                )
              }}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {filtradas.length ===
        0 ? (
          <div className="px-6 py-16 text-center">
            <Wrench className="mx-auto h-9 w-9 text-slate-300" />

            <p className="mt-3 text-sm font-semibold text-slate-700">
              Nenhuma OS encontrada
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Ajuste os filtros ou crie uma nova Ordem de Serviço.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px]">
              <thead className="bg-slate-50">
                <tr className="border-b border-slate-200 text-left">
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    OS
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Veículo
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Serviço
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Prioridade
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Prazo
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Abertura
                  </th>
                </tr>
              </thead>

              <tbody>
                {filtradas.map(
                  (ordem) => (
                    <tr
                      key={
                        ordem.id
                      }
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4 align-top">
                        <span className="text-sm font-bold text-blue-700">
                          #
                          {String(
                            ordem.numero
                          ).padStart(
                            6,
                            '0'
                          )}
                        </span>
                      </td>

                      <td className="px-5 py-4 align-top">
                        <p className="text-sm font-semibold text-slate-800">
                          {
                            ordem
                              .veiculo
                              ?.placa ??
                            '—'
                          }
                        </p>

                        {ordem
                          .veiculo
                          ?.codigo_frota && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            Frota{' '}
                            {
                              ordem
                                .veiculo
                                .codigo_frota
                            }
                          </p>
                        )}
                      </td>

                      <td className="max-w-[330px] px-5 py-4 align-top">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {
                            ordem.titulo
                          }
                        </p>

                        {ordem.descricao && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                            {
                              ordem.descricao
                            }
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4 align-top">
                        <span
                          className={`text-sm ${
                            PRIORIDADE_CLASS[
                              ordem
                                .prioridade
                            ]
                          }`}
                        >
                          {
                            PRIORIDADE_LABEL[
                              ordem
                                .prioridade
                            ]
                          }
                        </span>
                      </td>

                      <td className="px-5 py-4 align-top">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                            STATUS_CLASS[
                              ordem
                                .status
                            ]
                          }`}
                        >
                          {
                            STATUS_LABEL[
                              ordem
                                .status
                            ]
                          }
                        </span>
                      </td>

                      <td className="px-5 py-4 align-top text-sm text-slate-600">
                        {formatarDataHora(
                          ordem.prazo_em
                        )}
                      </td>

                      <td className="px-5 py-4 align-top text-sm text-slate-500">
                        {formatarDataHora(
                          ordem.criado_em
                        )}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}