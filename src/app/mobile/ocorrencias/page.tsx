import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
} from 'lucide-react'

import { listarOcorrencias } from '@/lib/actions/ocorrencias'
import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileShell } from '@/components/system/mobile/MobileShell'
import { listarVeiculosChecklistAutorizados } from '@/lib/actions/checklist-profile-access'

type OcorrenciaMobile = {
  id: string
  numero: number
  descricao: string
  gravidade: string
  status: string
  status_tratativa?: string | null
  bloqueante?: boolean | null
  criado_em: string
  veiculos?: {
    id: string
    placa: string
    codigo_frota: string | null
    tipo?: string
  } | null
}

const STATUS_ENCERRADOS = [
  'resolvida',
  'reprovada',
  'cancelada',
  'validada_liberada',
  'liberado_apos_validacao',
  'liberada_apos_validacao',
  'concluida',
]

function statusPrincipal(ocorrencia: OcorrenciaMobile) {
  return ocorrencia.status_tratativa || ocorrencia.status
}

function encerrada(ocorrencia: OcorrenciaMobile) {
  const status = statusPrincipal(ocorrencia)

  return (
    STATUS_ENCERRADOS.includes(status) ||
    STATUS_ENCERRADOS.includes(ocorrencia.status)
  )
}

function formatarDataHora(valor: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(valor))
}

function formatarStatus(valor: string) {
  const labels: Record<string, string> = {
    aberta: 'Pendente',
    encaminhada: 'Encaminhada',
    em_analise: 'Em análise',
    em_analise_manutencao: 'Em análise',
    em_execucao: 'Em tratamento',
    encaminhado_manutencao: 'Encaminhada',
    aguardando_manutencao: 'Aguardando manutenção',
    aguardando_devolutiva_manutencao: 'Aguardando retorno',
    aguardando_envio_oficina: 'Aguardando oficina',
    em_oficina: 'Em oficina',
    resolvido_aguardando_validacao: 'Aguardando validação',
    aguardando_validacao: 'Aguardando validação',
    validada_liberada: 'Liberada',
    liberado_apos_validacao: 'Liberada',
    liberada_apos_validacao: 'Liberada',
    resolvida: 'Resolvida',
    concluida: 'Concluída',
    cancelada: 'Cancelada',
    reprovada: 'Reprovada',
  }

  return (
    labels[valor] ??
    valor
      .replaceAll('_', ' ')
      .replace(
        /\b\w/g,
        (letra: string) => letra.toUpperCase()
      )
  )
}

export default async function MobileOcorrenciasPage() {
  const veiculos = await listarVeiculosChecklistAutorizados()
  const dados = await listarOcorrencias({
    veiculo_ids: veiculos.map((veiculo) => veiculo.id),
  }).catch(() => [])
  const ocorrencias = (dados ?? []) as unknown as OcorrenciaMobile[]

  const ativas = ocorrencias.filter((ocorrencia) => !encerrada(ocorrencia))
  const finalizadas = ocorrencias.filter(encerrada)

  const criticas = ativas.filter(
    (ocorrencia) => ocorrencia.gravidade === 'critica'
  ).length

  return (
    <MobileShell>
      <div className="min-h-full bg-surface-muted">
        <MobileHeader
          title="Ocorrências"
          subtitle={`${ativas.length} pendente(s) na consulta atual`}
        />

        <div className="space-y-3 px-4 py-4 pb-6">
          <section className="grid grid-cols-3 overflow-hidden rounded-[9px] border border-line bg-white">
            <div className="border-r border-line px-3 py-3">
              <AlertTriangle
                className="h-4 w-4 text-state-warn"
                strokeWidth={1.75}
              />

              <p className="tabular mt-2 text-xl font-semibold text-ink">
                {ativas.length}
              </p>

              <p className="mt-0.5 text-[10px] text-ink-muted">
                Pendentes
              </p>
            </div>

            <div className="border-r border-line px-3 py-3">
              <AlertTriangle
                className="h-4 w-4 text-state-danger"
                strokeWidth={1.75}
              />

              <p className="tabular mt-2 text-xl font-semibold text-ink">
                {criticas}
              </p>

              <p className="mt-0.5 text-[10px] text-ink-muted">
                Críticas
              </p>
            </div>

            <div className="px-3 py-3">
              <CheckCircle2
                className="h-4 w-4 text-state-ok"
                strokeWidth={1.75}
              />

              <p className="tabular mt-2 text-xl font-semibold text-ink">
                {finalizadas.length}
              </p>

              <p className="mt-0.5 text-[10px] text-ink-muted">
                Encerradas
              </p>
            </div>
          </section>

          <section className="overflow-hidden rounded-[9px] border border-line bg-white">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">
                Pendências atuais
              </h2>

              <p className="mt-0.5 text-xs text-ink-muted">
                Problemas que ainda exigem acompanhamento ou tratativa.
              </p>
            </div>

            {ativas.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <CheckCircle2
                  className="mx-auto h-7 w-7 text-state-ok"
                  strokeWidth={1.5}
                />

                <p className="mt-3 text-sm font-medium text-ink-secondary">
                  Nenhuma ocorrência pendente
                </p>

                <p className="mt-1 text-xs text-ink-muted">
                  Não há tratativas abertas nessa consulta.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line-soft">
                {ativas.slice(0, 50).map((ocorrencia) => (
                  <div
                    key={ocorrencia.id}
                    className="px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="tabular text-[10px] font-semibold text-ink-faint">
                        OCORRÊNCIA #{ocorrencia.numero}
                      </span>

                      {ocorrencia.bloqueante && (
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-state-danger">
                          <span className="h-1.5 w-1.5 rounded-full bg-state-danger" />
                          Bloqueante
                        </span>
                      )}
                    </div>

                    <p className="tabular mt-1 text-sm font-semibold text-ink">
                      {ocorrencia.veiculos?.placa ?? 'Veículo'}

                      {ocorrencia.veiculos?.codigo_frota
                        ? ` · Frota ${ocorrencia.veiculos.codigo_frota}`
                        : ''}
                    </p>

                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                      {ocorrencia.descricao || 'Sem descrição.'}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10px] font-medium ${
                          ocorrencia.gravidade === 'critica'
                            ? 'text-state-danger'
                            : 'text-state-warn'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            ocorrencia.gravidade === 'critica'
                              ? 'bg-state-danger'
                              : 'bg-state-warn'
                          }`}
                        />

                        {formatarStatus(statusPrincipal(ocorrencia))}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[10px] text-ink-faint">
                        <Clock3
                          className="h-3 w-3"
                          strokeWidth={1.75}
                        />

                        {formatarDataHora(ocorrencia.criado_em)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {finalizadas.length > 0 && (
            <section className="overflow-hidden rounded-[9px] border border-line bg-white">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold text-ink">
                  Encerradas recentemente
                </h2>
              </div>

              <div className="divide-y divide-line-soft">
                {finalizadas.slice(0, 20).map((ocorrencia) => (
                  <div
                    key={ocorrencia.id}
                    className="flex min-h-[60px] items-center gap-3 px-4 py-2.5"
                  >
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-state-ok"
                      strokeWidth={1.75}
                    />

                    <div className="min-w-0 flex-1">
                      <p className="tabular truncate text-xs font-semibold text-ink">
                        {ocorrencia.veiculos?.placa ??
                          `Ocorrência #${ocorrencia.numero}`}
                      </p>

                      <p className="mt-0.5 truncate text-[10px] text-ink-muted">
                        {formatarStatus(statusPrincipal(ocorrencia))}
                        {' · '}
                        {formatarDataHora(ocorrencia.criado_em)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </MobileShell>
  )
}
