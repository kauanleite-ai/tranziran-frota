'use client'

import {
  useMemo,
  useState,
} from 'react'
import {
  FileText,
  Search,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import {
  ErpMetricStrip,
  type ErpMetricItem,
} from '@/components/erp/ErpMetricStrip'
import { ErpPanel } from '@/components/erp/ErpPanel'
import type {
  DocumentoCentral,
  DocumentoTipoCentral,
  EntidadeDocumento,
  StatusDocumento,
} from '@/lib/actions/documentos'

interface DocumentosClienteProps {
  documentosIniciais: DocumentoCentral[]
  tipos: DocumentoTipoCentral[]
}

type BadgeVariant =
  | 'green'
  | 'red'
  | 'yellow'
  | 'blue'
  | 'gray'
  | 'orange'
  | 'purple'

const STATUS_CONFIG: Record<
  StatusDocumento,
  {
    label: string
    variant: BadgeVariant
  }
> = {
  vencido: {
    label: 'Vencido',
    variant: 'red',
  },
  critico: {
    label: 'Crítico',
    variant: 'red',
  },
  vencendo: {
    label: 'Vencendo',
    variant: 'orange',
  },
  atencao: {
    label: 'Atenção',
    variant: 'yellow',
  },
  em_dia: {
    label: 'Em dia',
    variant: 'green',
  },
  sem_vencimento: {
    label: 'Sem vencimento',
    variant: 'blue',
  },
  validade_nao_informada: {
    label: 'Validade pendente',
    variant: 'gray',
  },
}

const ENTIDADE_LABEL: Record<
  EntidadeDocumento,
  string
> = {
  motorista: 'Motorista',
  veiculo: 'Veículo',
  empresa: 'Empresa',
  operacao: 'Operação',
}

function normalizar(valor: string) {
  return valor
    .normalize('NFD')
    .replace(
      /[\u0300-\u036f]/g,
      ''
    )
    .toLowerCase()
}

function formatarData(
  data: string | null
) {
  if (!data) return '—'

  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      timeZone: 'UTC',
    }
  ).format(
    new Date(`${data}T00:00:00Z`)
  )
}

function textoPrazo(
  documento: DocumentoCentral
) {
  if (
    documento.status_vencimento ===
    'sem_vencimento'
  ) {
    return 'Sem vencimento'
  }

  if (
    documento.dias_para_vencer ===
    null
  ) {
    return 'Prazo não informado'
  }

  if (
    documento.dias_para_vencer < 0
  ) {
    const dias = Math.abs(
      documento.dias_para_vencer
    )

    return `Vencido há ${dias} dia${
      dias === 1 ? '' : 's'
    }`
  }

  if (
    documento.dias_para_vencer === 0
  ) {
    return 'Vence hoje'
  }

  return `Vence em ${
    documento.dias_para_vencer
  } dia${
    documento.dias_para_vencer === 1
      ? ''
      : 's'
  }`
}

export function DocumentosCliente({
  documentosIniciais,
  tipos,
}: DocumentosClienteProps) {
  const [busca, setBusca] =
    useState('')
  const [entidade, setEntidade] =
    useState('todos')
  const [status, setStatus] =
    useState('todos')
  const [tipo, setTipo] =
    useState('todos')

  const metricas =
    useMemo(() => {
      return {
        total:
          documentosIniciais.length,

        vencidos:
          documentosIniciais.filter(
            (documento) =>
              documento.status_vencimento ===
              'vencido'
          ).length,

        criticos:
          documentosIniciais.filter(
            (documento) =>
              documento.status_vencimento ===
              'critico'
          ).length,

        vencendo:
          documentosIniciais.filter(
            (documento) =>
              documento.status_vencimento ===
              'vencendo'
          ).length,

        atencao:
          documentosIniciais.filter(
            (documento) =>
              documento.status_vencimento ===
              'atencao'
          ).length,

        emDia:
          documentosIniciais.filter(
            (documento) =>
              documento.status_vencimento ===
              'em_dia'
          ).length,
      }
    }, [documentosIniciais])

  const metricasItens:
    ErpMetricItem[] =
    useMemo(
      () => [
        {
          key: 'todos',
          label: 'Total',
          value: metricas.total,
          tone: 'blue',
        },
        {
          key: 'vencido',
          label: 'Vencidos',
          value: metricas.vencidos,
          tone: 'red',
        },
        {
          key: 'critico',
          label: 'Críticos',
          value: metricas.criticos,
          tone: 'red',
        },
        {
          key: 'vencendo',
          label: 'Vencendo',
          value: metricas.vencendo,
          tone: 'orange',
        },
        {
          key: 'atencao',
          label: 'Atenção',
          value: metricas.atencao,
          tone: 'yellow',
        },
        {
          key: 'em_dia',
          label: 'Em dia',
          value: metricas.emDia,
          tone: 'green',
        },
      ],
      [metricas]
    )

  const documentosFiltrados =
    useMemo(() => {
      const termo = normalizar(
        busca.trim()
      )

      return documentosIniciais.filter(
        (documento) => {
          if (
            entidade !== 'todos' &&
            documento.entidade_tipo !==
              entidade
          ) {
            return false
          }

          if (
            status !== 'todos' &&
            documento.status_vencimento !==
              status
          ) {
            return false
          }

          if (
            tipo !== 'todos' &&
            documento.tipo_id !== tipo
          ) {
            return false
          }

          if (!termo) {
            return true
          }

          const conteudo = normalizar(
            [
              documento.tipo_nome,
              documento.vinculo_nome,
              documento.numero ?? '',
              documento.orgao_emissor ??
                '',
              documento.referencia_operacional ??
                '',
            ].join(' ')
          )

          return conteudo.includes(termo)
        }
      )
    }, [
      busca,
      documentosIniciais,
      entidade,
      status,
      tipo,
    ])

  function selecionarMetrica(
    key: string
  ) {
    setStatus(key)
  }

  return (
    <div className="trz-page-content space-y-4">
      <ErpMetricStrip
        items={metricasItens}
        activeKey={status}
        onSelect={selecionarMetrica}
        columns={6}
      />

      <ErpPanel
        title="Filtros"
        description="Refine a consulta por vínculo, situação ou tipo documental."
      >
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-[minmax(280px,1fr)_170px_170px_220px] xl:items-center">
          <label className="relative min-w-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

            <input
              type="search"
              value={busca}
              onChange={(event) =>
                setBusca(
                  event.target.value
                )
              }
              placeholder="Buscar documento, motorista, placa..."
              className="trz-compact-input w-full pl-8"
              aria-label="Buscar documentos"
            />
          </label>

          <select
            value={entidade}
            onChange={(event) =>
              setEntidade(
                event.target.value
              )
            }
            className="trz-compact-input w-full"
            aria-label="Filtrar por vínculo"
          >
            <option value="todos">
              Todos os vínculos
            </option>

            <option value="motorista">
              Motoristas
            </option>

            <option value="veiculo">
              Veículos
            </option>

            <option value="empresa">
              Empresas
            </option>

            <option value="operacao">
              Operações
            </option>
          </select>

          <select
            value={status}
            onChange={(event) =>
              setStatus(
                event.target.value
              )
            }
            className="trz-compact-input w-full"
            aria-label="Filtrar por status"
          >
            <option value="todos">
              Todos os status
            </option>

            <option value="vencido">
              Vencidos
            </option>

            <option value="critico">
              Críticos
            </option>

            <option value="vencendo">
              Vencendo
            </option>

            <option value="atencao">
              Atenção
            </option>

            <option value="em_dia">
              Em dia
            </option>

            <option value="sem_vencimento">
              Sem vencimento
            </option>

            <option value="validade_nao_informada">
              Validade pendente
            </option>
          </select>

          <select
            value={tipo}
            onChange={(event) =>
              setTipo(
                event.target.value
              )
            }
            className="trz-compact-input w-full"
            aria-label="Filtrar por documento"
          >
            <option value="todos">
              Todos os documentos
            </option>

            {tipos.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.nome}
              </option>
            ))}
          </select>
        </div>

        <div className="trz-filter-footer">
          <span>
            {
              documentosFiltrados.length
            }{' '}
            de{' '}
            {documentosIniciais.length}{' '}
            documento(s)
          </span>

          <span>
            {tipos.length} tipos
            documentais configurados
          </span>
        </div>
      </ErpPanel>

      <ErpPanel
        title="Documentos"
        description="Situação atual dos documentos sob controle da Frota."
        noPadding
      >
        {documentosFiltrados.length ===
        0 ? (
          <div className="trz-empty-state">
            <div className="trz-empty-icon">
              <FileText className="h-4 w-4" />
            </div>

            <h3 className="mt-3 text-[12px] font-bold text-slate-700">
              Nenhum documento encontrado
            </h3>

            <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-500">
              A estrutura documental está
              pronta. Os documentos
              cadastrados aparecerão aqui
              com seus respectivos
              vencimentos.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="trz-erp-table">
              <thead>
                <tr>
                  <th className="text-left">
                    Documento
                  </th>

                  <th className="text-left">
                    Vinculado a
                  </th>

                  <th className="text-left">
                    Número
                  </th>

                  <th className="text-left">
                    Validade
                  </th>

                  <th className="text-left">
                    Situação
                  </th>

                  <th className="text-left">
                    Arquivo
                  </th>
                </tr>
              </thead>

              <tbody>
                {documentosFiltrados.map(
                  (documento) => {
                    const statusInfo =
                      STATUS_CONFIG[
                        documento
                          .status_vencimento
                      ]

                    return (
                      <tr
                        key={
                          documento.id
                        }
                      >
                        <td>
                          <p className="font-semibold text-slate-800">
                            {
                              documento.tipo_nome
                            }
                          </p>

                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {
                              ENTIDADE_LABEL[
                                documento
                                  .entidade_tipo
                              ]
                            }
                          </p>
                        </td>

                        <td>
                          {
                            documento.vinculo_nome
                          }
                        </td>

                        <td className="trz-mono text-slate-600">
                          {documento.numero ||
                            '—'}
                        </td>

                        <td>
                          <p>
                            {formatarData(
                              documento.data_validade
                            )}
                          </p>

                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {textoPrazo(
                              documento
                            )}
                          </p>
                        </td>

                        <td>
                          <Badge
                            variant={
                              statusInfo.variant
                            }
                          >
                            {
                              statusInfo.label
                            }
                          </Badge>
                        </td>

                        <td>
                          {documento.arquivo_path ? (
                            <Badge variant="blue">
                              Arquivo cadastrado
                            </Badge>
                          ) : (
                            <Badge variant="gray">
                              Sem arquivo
                            </Badge>
                          )}
                        </td>
                      </tr>
                    )
                  }
                )}
              </tbody>
            </table>
          </div>
        )}
      </ErpPanel>
    </div>
  )
}