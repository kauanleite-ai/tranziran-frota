import Link from 'next/link'
import { obterAcessoModulo } from '@/lib/auth/modulos'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import type { ErpMetricItem } from '@/components/erp/ErpMetricStrip'
import { ErpPanel } from '@/components/erp/ErpPanel'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  XCircle,
} from 'lucide-react'
import { formatarData } from '@/utils'

export const dynamic = 'force-dynamic'

async function getDashboardData() {
  const supabase = await createClient()

  const [
    veiculosResultado,
    semChecklistResultado,
    comChecklistResultado,
    vencidasResultado,
    abertasResultado,
    criticasResultado,
    ultimosResultado,
  ] = await Promise.all([
    supabase.from('veiculos').select('*', { count: 'exact', head: true }).eq('status', 'ativo'),
    supabase.from('veiculos').select('*', { count: 'exact', head: true })
      .eq('status', 'ativo').eq('checklist_base_concluido', false),
    supabase.from('veiculos').select('*', { count: 'exact', head: true })
      .eq('status', 'ativo').eq('checklist_base_concluido', true),
    supabase.from('auditoria_agendamentos').select('*', { count: 'exact', head: true })
      .eq('status', 'vencida'),
    supabase.from('ocorrencias').select('*', { count: 'exact', head: true })
      .in('status', ['aberta', 'em_analise', 'aguardando_manutencao']),
    supabase.from('ocorrencias').select('*', { count: 'exact', head: true })
      .eq('gravidade', 'critica').in('status', ['aberta', 'em_analise', 'aguardando_manutencao']),
    supabase.from('checklists').select(`
      id, tipo, status, data_conclusao, km,
      veiculos(placa, codigo_frota), motoristas(nome)
    `).eq('status', 'concluido').order('data_conclusao', { ascending: false }).limit(5),
  ])

  const resultados = [veiculosResultado, semChecklistResultado, comChecklistResultado, vencidasResultado,
    abertasResultado, criticasResultado, ultimosResultado]
  const erros = resultados.flatMap((resultado) => resultado.error ? [resultado.error] : [])
  if (erros.length > 0) {
    throw new Error(erros.map((erro) => `${erro.code}: ${erro.message}`).join(' | '))
  }

  const emSete = new Date()
  emSete.setDate(emSete.getDate() + 7)
  const { count: auditoriasEmBreve, error: errorAuditoriasEmBreve } =
    await supabase.from('auditoria_agendamentos')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pendente')
      .lte('data_agendada', emSete.toISOString())
      .gte('data_agendada', new Date().toISOString())

  if (errorAuditoriasEmBreve) {
    throw new Error(`${errorAuditoriasEmBreve.code}: ${errorAuditoriasEmBreve.message}`)
  }

  const totalVeiculos = veiculosResultado.count
  const semChecklistBase = semChecklistResultado.count
  const auditoriasVencidas = vencidasResultado.count
  const ocorrenciasAbertas = abertasResultado.count
  const ocorrenciasCriticas = criticasResultado.count
  const ultimosChecklists = ultimosResultado.data
  if ([totalVeiculos, semChecklistBase, comChecklistResultado.count, auditoriasVencidas, auditoriasEmBreve, ocorrenciasAbertas, ocorrenciasCriticas].some((n) => n === null) || ultimosChecklists === null) {
    throw new Error('Consulta do dashboard retornou dados incompletos.')
  }

  return {
    totalVeiculos: totalVeiculos ?? 0,
    semChecklistBase: semChecklistBase ?? 0,
    comChecklistBase: comChecklistResultado.count ?? 0,
    auditoriasVencidas:
      auditoriasVencidas ?? 0,
    auditoriasEmBreve:
      auditoriasEmBreve ?? 0,
    ocorrenciasAbertas:
      ocorrenciasAbertas ?? 0,
    ocorrenciasCriticas:
      ocorrenciasCriticas ?? 0,
    ultimosChecklists:
      ultimosChecklists ?? [],
  }
}

export default async function DashboardPage() {
  let dados: Awaited<ReturnType<typeof getDashboardData>> | null = null

  try {
    dados = await getDashboardData()
  } catch (error) {
    console.error('[trz-frota] Dashboard sem dados por erro de consulta:', error)
  }

  if (!dados) {
    return (
      <div className="flex flex-1 flex-col">
        <Header eyebrow="Frota / visão operacional" title="Dashboard"
          subtitle="Visão consolidada da operação, inspeções e pendências da frota." />
        <div className="trz-page-content">
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
            <h2 className="font-bold">Dados operacionais indisponíveis</h2>
            <p className="mt-2">
              O banco não respondeu corretamente a uma ou mais consultas do Dashboard.
              Os indicadores não serão exibidos como zero até a conexão e as permissões estarem corretas.
            </p>
            <p className="mt-2">Consulte o terminal do servidor para identificar a falha.</p>
          </div>
        </div>
      </div>
    )
  }

  const [acessoFrota, acessoChecklist, acessoDashboard, acessoCarretas, acessoVida] = await Promise.all([
    obterAcessoModulo('frota'), obterAcessoModulo('checklist'), obterAcessoModulo('dashboard'),
    obterAcessoModulo('manutencao_carretas'), obterAcessoModulo('registro_vida'),
  ])
  const admin = [acessoFrota, acessoChecklist, acessoDashboard, acessoCarretas, acessoVida].some((a) => a?.perfil === 'admin')
  const metricas: ErpMetricItem[] = [
    {
      key: 'veiculos',
      label: 'Veículos ativos',
      value: dados.totalVeiculos,
      tone: 'blue',
    },
    {
      key: 'sem-checklist',
      label: 'Sem checklist base',
      value: dados.semChecklistBase,
      tone:
        dados.semChecklistBase > 0
          ? 'orange'
          : 'green',
    },
    {
      key: 'auditorias-vencidas',
      label: 'Auditorias vencidas',
      value: dados.auditoriasVencidas,
      tone:
        dados.auditoriasVencidas > 0
          ? 'red'
          : 'green',
    },
    {
      key: 'auditorias-proximas',
      label: 'Vencem em 7 dias',
      value: dados.auditoriasEmBreve,
      tone:
        dados.auditoriasEmBreve > 0
          ? 'yellow'
          : 'green',
    },
    {
      key: 'ocorrencias',
      label: 'Ocorrências abertas',
      value: dados.ocorrenciasAbertas,
      tone:
        dados.ocorrenciasAbertas > 0
          ? 'orange'
          : 'green',
    },
    {
      key: 'criticas',
      label: 'Ocorrências críticas',
      value: dados.ocorrenciasCriticas,
      tone:
        dados.ocorrenciasCriticas > 0
          ? 'red'
          : 'green',
    },
  ]

  return (
    <div className="flex flex-1 flex-col">
      <Header
        eyebrow="Frota / visão operacional"
        title="Dashboard"
        subtitle="Visão consolidada da operação, inspeções e pendências da frota."
      />

      <div className="trz-page-content space-y-4">
        {dados.totalVeiculos === 0 && (
          <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">
            Nenhum veículo ativo foi retornado pelo banco conectado a este ambiente.
            Confirme o projeto Supabase configurado antes de cadastrar veículos novamente.
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {metricas.map((item) => {
            const href = acessoFrota && item.key === 'veiculos' ? '/veiculos?status=ativo'
              : acessoFrota && item.key === 'sem-checklist' ? '/veiculos?status=ativo&checklist=pendente'
              : admin && item.key.startsWith('auditorias') ? '/auditorias'
              : acessoFrota && (item.key === 'ocorrencias' || item.key === 'criticas') ? '/ocorrencias' : null
            const label = item.key.startsWith('auditorias') ? 'Consultar auditorias' : item.key === 'ocorrencias' || item.key === 'criticas' ? 'Consultar ocorrências' : 'Consultar veículos filtrados'
            return <section key={item.key} className="rounded-[8px] border border-line bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{item.label}</div>
              <div className="mt-1 flex items-center gap-2"><span className={`trz-metric-dot is-${item.tone ?? 'blue'}`} /><strong className="text-3xl font-bold tabular-nums text-navy-900">{item.value}</strong></div>
              {href && <Link href={href} className="mt-2 inline-flex min-h-8 items-center text-sm font-semibold text-navy-700 underline-offset-4 hover:underline">{label} <span aria-hidden="true" className="ml-1">›</span></Link>}
            </section>
          })}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <ErpPanel title="Cobertura de inspeções" description="Checklist base da frota ativa">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm"><strong className="text-xl tabular-nums text-navy-900">{dados.comChecklistBase} / {dados.totalVeiculos}</strong><span className="text-ink-muted">Veículos com base concluída</span></div>
            <progress className="mt-3 h-3 w-full accent-[#0E2C68]" aria-label="Cobertura de checklist base" max={Math.max(1, dados.totalVeiculos)} value={dados.comChecklistBase} />
            <p className="mt-2 text-sm text-ink-muted">{dados.semChecklistBase} veículo(s) com checklist base pendente.</p>
          </ErpPanel>
          <ErpPanel title="Atalhos de gestão" description="Acesse o módulo correspondente à sua tarefa">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                acessoChecklist && { href: '/checklists', label: 'Consultar checklists' },
                acessoFrota && { href: '/frota/os', label: 'Ordens de serviço de frota' },
                acessoCarretas && { href: '/manutencao-carretas', label: 'Gestão de carretas' },
                acessoVida && { href: '/registro-vida', label: 'Linha de Vida' },
              ].map((item) => item && <Link key={item.href} href={item.href} className="flex min-h-11 items-center justify-between rounded-md border border-line bg-surface-subtle px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50">{item.label}<span aria-hidden="true">›</span></Link>)}
              {!acessoChecklist && !acessoFrota && !acessoCarretas && !acessoVida && <p className="text-sm text-ink-muted">Nenhum atalho adicional autorizado.</p>}
            </div>
          </ErpPanel>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <ErpPanel
            title="Atividade recente"
            description="Últimos 5 checklists concluídos"
            actions={acessoChecklist && <Link href="/checklists" className="text-sm font-semibold text-navy-700 hover:underline">Ver todos</Link>}
            noPadding
          >
            {dados.ultimosChecklists.length === 0 ? (
              <div className="trz-empty-state">
                <div className="trz-empty-icon">
                  <ClipboardCheck className="h-4 w-4" />
                </div>

                <p className="mt-3 text-[12px] font-bold text-slate-700">
                  Nenhum checklist realizado
                </p>

                <p className="mt-1 text-[11px] text-slate-500">
                  Os registros mais recentes aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="trz-erp-table">
                  <thead>
                    <tr>
                      <th className="text-left">
                        Veículo
                      </th>

                      <th className="text-left">
                        Motorista
                      </th>

                      <th className="text-left">
                        Tipo
                      </th>

                      <th className="text-left">
                        Data
                      </th>

                      <th className="text-right">
                        KM
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {dados.ultimosChecklists.map(
                      (
                        c: Record<
                          string,
                          unknown
                        >
                      ) => {
                        const veiculo =
                          c.veiculos as {
                            placa: string
                            codigo_frota?: string
                          } | null

                        const motorista =
                          c.motoristas as {
                            nome: string
                          } | null

                        const tipo =
                          c.tipo as string

                        return (
                          <tr
                            key={
                              c.id as string
                            }
                          >
                            <td>
                              <span className="trz-mono font-semibold text-[#123E8A]">
                                {acessoChecklist ? <Link href={`/checklists/${c.id as string}`} className="hover:underline">{veiculo?.placa ?? 'Ver checklist'}</Link> : (veiculo?.placa ?? '—')}
                              </span>

                              {veiculo?.codigo_frota && (
                                <span className="ml-1.5 text-[10px] text-slate-400">
                                  {
                                    veiculo.codigo_frota
                                  }
                                </span>
                              )}
                            </td>

                            <td>
                              {motorista?.nome ??
                                'Sem motorista'}
                            </td>

                            <td>
                              <Badge
                                variant={
                                  tipo === 'base'
                                    ? 'purple'
                                    : tipo ===
                                        'saida'
                                      ? 'blue'
                                      : 'green'
                                }
                              >
                                {tipo === 'base'
                                  ? 'Base'
                                  : tipo ===
                                      'saida'
                                    ? 'Saída'
                                    : 'Retorno'}
                              </Badge>
                            </td>

                            <td className="text-slate-500">
                              {formatarData(
                                c.data_conclusao as string
                              )}
                            </td>

                            <td className="trz-mono text-right">
                              {(c.km as number | null) ??
                                '—'}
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

          <ErpPanel
            title="Alertas e pendências"
            description="Itens que exigem acompanhamento"
          >
            <div className="space-y-2">
              {dados.semChecklistBase > 0 && (
                <div className="trz-alert is-warning">
                  <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />

                  <div>
                    <p className="text-[11px] font-bold text-amber-800">
                      {dados.semChecklistBase}{' '}
                      veículo(s) sem checklist base
                    </p>

                    <p className="mt-0.5 text-[10px] text-amber-700">
                      Aguardando registro inicial.
                    </p>
                  </div>
                </div>
              )}

              {dados.auditoriasVencidas > 0 && (
                <div className="trz-alert is-danger">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />

                  <div>
                    <p className="text-[11px] font-bold text-red-800">
                      {dados.auditoriasVencidas}{' '}
                      auditoria(s) vencida(s)
                    </p>

                    <p className="mt-0.5 text-[10px] text-red-700">
                      Prazo operacional ultrapassado.
                    </p>
                  </div>
                </div>
              )}

              {dados.ocorrenciasCriticas > 0 && (
                <div className="trz-alert is-danger">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />

                  <div>
                    <p className="text-[11px] font-bold text-red-800">
                      {dados.ocorrenciasCriticas}{' '}
                      ocorrência(s) crítica(s)
                    </p>

                    <p className="mt-0.5 text-[10px] text-red-700">
                      Atenção imediata necessária.
                    </p>
                  </div>
                </div>
              )}

              {dados.semChecklistBase === 0 &&
                dados.auditoriasVencidas ===
                  0 &&
                dados.ocorrenciasCriticas ===
                  0 && (
                  <div className="trz-alert is-success">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />

                    <div>
                      <p className="text-[11px] font-bold text-green-800">
                        Operação sem pendências críticas
                      </p>

                      <p className="mt-0.5 text-[10px] text-green-700">
                        Nenhum alerta crítico neste momento.
                      </p>
                    </div>
                  </div>
                )}
            </div>
          </ErpPanel>
        </div>
      </div>
    </div>
  )
}