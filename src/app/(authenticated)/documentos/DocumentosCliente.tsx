'use client'

import { useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileText,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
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

const ENTIDADE_LABEL: Record<EntidadeDocumento, string> = {
  motorista: 'Motorista',
  veiculo: 'Veículo',
  empresa: 'Empresa',
  operacao: 'Operação',
}

function normalizar(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function formatarData(data: string | null) {
  if (!data) return '—'

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
  }).format(new Date(`${data}T00:00:00Z`))
}

function textoPrazo(documento: DocumentoCentral) {
  if (documento.status_vencimento === 'sem_vencimento') {
    return 'Sem vencimento'
  }

  if (documento.dias_para_vencer === null) {
    return 'Prazo não informado'
  }

  if (documento.dias_para_vencer < 0) {
    const dias = Math.abs(documento.dias_para_vencer)

    return `Vencido há ${dias} dia${dias === 1 ? '' : 's'}`
  }

  if (documento.dias_para_vencer === 0) {
    return 'Vence hoje'
  }

  return `Vence em ${documento.dias_para_vencer} dia${
    documento.dias_para_vencer === 1 ? '' : 's'
  }`
}

export function DocumentosCliente({
  documentosIniciais,
  tipos,
}: DocumentosClienteProps) {
  const [busca, setBusca] = useState('')
  const [entidade, setEntidade] = useState('todos')
  const [status, setStatus] = useState('todos')
  const [tipo, setTipo] = useState('todos')

  const metricas = useMemo(() => {
    return {
      vencidos: documentosIniciais.filter(
        (documento) =>
          documento.status_vencimento === 'vencido'
      ).length,

      criticos: documentosIniciais.filter(
        (documento) =>
          documento.status_vencimento === 'critico'
      ).length,

      vencendo: documentosIniciais.filter(
        (documento) =>
          documento.status_vencimento === 'vencendo'
      ).length,

      atencao: documentosIniciais.filter(
        (documento) =>
          documento.status_vencimento === 'atencao'
      ).length,

      emDia: documentosIniciais.filter(
        (documento) =>
          documento.status_vencimento === 'em_dia'
      ).length,
    }
  }, [documentosIniciais])

  const documentosFiltrados = useMemo(() => {
    const termo = normalizar(busca.trim())

    return documentosIniciais.filter((documento) => {
      if (
        entidade !== 'todos' &&
        documento.entidade_tipo !== entidade
      ) {
        return false
      }

      if (
        status !== 'todos' &&
        documento.status_vencimento !== status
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
          documento.orgao_emissor ?? '',
          documento.referencia_operacional ?? '',
        ].join(' ')
      )

      return conteudo.includes(termo)
    })
  }, [
    busca,
    documentosIniciais,
    entidade,
    status,
    tipo,
  ])

  return (
    <div className="p-6 space-y-6">
      {/* Indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <Card className="relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Vencidos
              </p>

              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricas.vencidos}
              </p>

              <p className="text-xs text-red-600 mt-1">
                Regularização necessária
              </p>
            </div>

            <ShieldAlert className="w-5 h-5 text-red-500" />
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Críticos
              </p>

              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricas.criticos}
              </p>

              <p className="text-xs text-red-600 mt-1">
                Vencem em até 7 dias
              </p>
            </div>

            <AlertCircle className="w-5 h-5 text-red-500" />
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Vencendo
              </p>

              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricas.vencendo}
              </p>

              <p className="text-xs text-orange-600 mt-1">
                Entre 8 e 30 dias
              </p>
            </div>

            <CalendarClock className="w-5 h-5 text-orange-500" />
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Atenção
              </p>

              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricas.atencao}
              </p>

              <p className="text-xs text-amber-600 mt-1">
                Entre 31 e 60 dias
              </p>
            </div>

            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Em dia
              </p>

              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricas.emDia}
              </p>

              <p className="text-xs text-green-600 mt-1">
                Acima de 60 dias
              </p>
            </div>

            <CheckCircle2 className="w-5 h-5 text-green-500" />
          </div>
        </Card>
      </div>

      {/* Filtros */}
      <Card>
        <div className="flex items-center gap-2 mb-4">
          <FileText className="w-4 h-4 text-slate-500" />

          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Controle documental
            </h2>

            <p className="text-xs text-slate-500 mt-0.5">
              Documentos de motoristas, veículos, empresas e operações.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />

            <input
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Buscar documento, motorista, placa..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={entidade}
            onChange={(event) => setEntidade(event.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="todos">Todos os vínculos</option>
            <option value="motorista">Motoristas</option>
            <option value="veiculo">Veículos</option>
            <option value="empresa">Empresas</option>
            <option value="operacao">Operações</option>
          </select>

          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="todos">Todos os status</option>
            <option value="vencido">Vencidos</option>
            <option value="critico">Críticos</option>
            <option value="vencendo">Vencendo</option>
            <option value="atencao">Atenção</option>
            <option value="em_dia">Em dia</option>
            <option value="sem_vencimento">Sem vencimento</option>
            <option value="validade_nao_informada">
              Validade pendente
            </option>
          </select>

          <select
            value={tipo}
            onChange={(event) => setTipo(event.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="todos">Todos os documentos</option>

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

        <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
          <p className="text-xs text-slate-500">
            {documentosFiltrados.length} de {documentosIniciais.length}{' '}
            documento(s)
          </p>

          <p className="text-xs text-slate-400">
            {tipos.length} tipos documentais configurados
          </p>
        </div>
      </Card>

      {/* Tabela */}
      <Card padding="none">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Documentos
          </h2>

          <p className="text-xs text-slate-500 mt-0.5">
            Situação atual dos documentos sob controle da Frota.
          </p>
        </div>

        {documentosFiltrados.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-slate-100 flex items-center justify-center">
              <FileText className="w-6 h-6 text-slate-400" />
            </div>

            <h3 className="mt-4 text-sm font-semibold text-slate-900">
              Nenhum documento encontrado
            </h3>

            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              A estrutura de controle documental está pronta. Os documentos
              cadastrados aparecerão aqui com seus respectivos vencimentos.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="text-left font-medium text-slate-500 px-5 py-3">
                    Documento
                  </th>

                  <th className="text-left font-medium text-slate-500 px-5 py-3">
                    Vinculado a
                  </th>

                  <th className="text-left font-medium text-slate-500 px-5 py-3">
                    Número
                  </th>

                  <th className="text-left font-medium text-slate-500 px-5 py-3">
                    Validade
                  </th>

                  <th className="text-left font-medium text-slate-500 px-5 py-3">
                    Situação
                  </th>

                  <th className="text-left font-medium text-slate-500 px-5 py-3">
                    Arquivo
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {documentosFiltrados.map((documento) => {
                  const statusInfo =
                    STATUS_CONFIG[documento.status_vencimento]

                  return (
                    <tr
                      key={documento.id}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-900">
                          {documento.tipo_nome}
                        </p>

                        <p className="text-xs text-slate-500 mt-0.5">
                          {ENTIDADE_LABEL[documento.entidade_tipo]}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-slate-700">
                        {documento.vinculo_nome}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {documento.numero || '—'}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-slate-700">
                          {formatarData(documento.data_validade)}
                        </p>

                        <p className="text-xs text-slate-500 mt-0.5">
                          {textoPrazo(documento)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <Badge variant={statusInfo.variant}>
                          {statusInfo.label}
                        </Badge>
                      </td>

                      <td className="px-5 py-4">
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
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}