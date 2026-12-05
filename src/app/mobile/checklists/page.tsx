import Link from 'next/link'
import { MobileChecklistDrafts } from '@/components/mobile/MobileChecklistDrafts'
import {
  ArrowRight,
  ClipboardCheck,
  Plus,
  WifiOff,
} from 'lucide-react'

import { listarChecklists } from '@/lib/actions/checklists'
import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileShell } from '@/components/system/mobile/MobileShell'
import { TIPO_CHECKLIST_LABEL } from '@/lib/constants'
import { listarVeiculosChecklistAutorizados } from '@/lib/actions/checklist-profile-access'
import { createClient } from '@/lib/supabase/server'
import { perfilSolicitante } from '@/lib/entrada-erp'

type ChecklistMobile = {
  id: string
  tipo: string
  status: string
  km: number | null
  data_inicio: string
  data_conclusao: string | null
  veiculos: {
    id: string
    placa: string
    codigo_frota: string | null
    tipo: string
  } | null
  motoristas: {
    id: string
    nome: string
    matricula: string
  } | null
}

function formatarDataHora(valor: string | null) {
  if (!valor) return '—'

  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(valor))
}

function statusVisual(status: string) {
  if (status === 'concluido') {
    return {
      label: 'Concluído',
      dot: 'bg-state-ok',
      text: 'text-state-ok',
    }
  }

  if (status === 'cancelado') {
    return {
      label: 'Cancelado',
      dot: 'bg-ink-faint',
      text: 'text-ink-muted',
    }
  }

  return {
    label: 'Em andamento',
    dot: 'bg-state-warn',
    text: 'text-state-warn',
  }
}

export default async function MobileChecklistsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const [veiculos, perfil] = await Promise.all([
    listarVeiculosChecklistAutorizados(), supabase.rpc('get_user_perfil'),
  ])
  const dados = await listarChecklists({
    veiculo_ids: veiculos.map((veiculo) => veiculo.id),
  }).catch(() => [])
  const checklists = (dados ?? []) as unknown as ChecklistMobile[]

  return (
    <MobileShell>
      <div className="min-h-full bg-surface-muted">
        <MobileHeader
          title="Checklists"
          subtitle={`${checklists.length} registro(s) carregado(s)`}
          rightSlot={
            <Link
              href="/mobile/checklists/novo"
              aria-label="Novo checklist"
              className="grid h-10 w-10 place-items-center rounded-[8px] bg-navy-900 text-white"
            >
              <Plus
                className="h-4 w-4"
                strokeWidth={1.75}
              />
            </Link>
          }
        />

        <div className="space-y-3 px-4 py-4 pb-6">
          {user && veiculos.length > 0 && <MobileChecklistDrafts key={user.id} userId={user.id} vehicles={veiculos.map(({ id, placa }) => ({ id, placa }))} />}
          {perfilSolicitante(perfil.data) && <Link href="/mobile/checklists/solicitacoes"
            className="flex min-h-11 items-center rounded-lg border bg-white px-4 font-semibold">Acompanhar OS solicitadas</Link>}
          <Link
            href="/mobile/offline"
            className="flex min-h-action w-full items-center justify-center gap-2 rounded-[8px] border border-navy-100 bg-navy-50 px-4 text-sm font-semibold text-navy-800 active:bg-navy-100"
          >
            <WifiOff className="h-4 w-4" strokeWidth={1.75} />
            Preparar operação offline
          </Link>

          <Link
            href="/mobile/checklists/novo"
            className="flex min-h-action w-full items-center justify-center gap-2 rounded-[8px] bg-navy-900 px-4 text-sm font-semibold text-white active:bg-navy-800"
          >
            <ClipboardCheck
              className="h-4 w-4"
              strokeWidth={1.75}
            />

            Iniciar novo checklist
          </Link>

          <Link
            href="/mobile/custodia/retorno"
            className="flex min-h-action w-full items-center justify-between rounded-[8px] border border-line bg-white px-4 text-sm font-semibold text-ink active:bg-surface-subtle"
          >
            <span>Custódias abertas / retorno</span>

            <ArrowRight
              className="h-4 w-4 text-ink-faint"
              strokeWidth={1.75}
            />
          </Link>
          <Link
            href="/mobile/custodia/transferencia"
            className="flex min-h-action w-full items-center justify-between rounded-[8px] border border-line bg-white px-4 text-sm font-semibold text-ink active:bg-surface-subtle"
          >
            <span>Transferir custódia</span>

            <ArrowRight
              className="h-4 w-4 text-ink-faint"
              strokeWidth={1.75}
            />
          </Link>
          <section className="overflow-hidden rounded-[9px] border border-line bg-white">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">
                Registros recentes
              </h2>

              <p className="mt-0.5 text-xs text-ink-muted">
                Checklists registrados na operação.
              </p>
            </div>

            {checklists.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <ClipboardCheck
                  className="mx-auto h-7 w-7 text-ink-faint"
                  strokeWidth={1.5}
                />

                <p className="mt-3 text-sm font-medium text-ink-secondary">
                  Nenhum checklist encontrado
                </p>

                <p className="mt-1 text-xs text-ink-muted">
                  Inicie uma inspeção para criar o primeiro registro.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line-soft">
                {checklists.slice(0, 50).map((checklist) => {
                  const status = statusVisual(checklist.status)

                  return (
                    <Link
                      key={checklist.id}
                      href={`/mobile/checklists/${checklist.id}`}
                      className="flex min-h-[72px] items-center gap-3 px-4 py-3 transition-colors active:bg-surface-subtle"
                    >
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[7px] bg-navy-50 text-navy-700">
                        <ClipboardCheck
                          className="h-4 w-4"
                          strokeWidth={1.75}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="tabular truncate text-sm font-semibold text-ink">
                            {checklist.veiculos?.placa ?? 'Veículo'}
                          </p>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 text-[10px] font-medium ${status.text}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${status.dot}`}
                            />

                            {status.label}
                          </span>
                        </div>

                        <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                          {TIPO_CHECKLIST_LABEL[
                            checklist.tipo as keyof typeof TIPO_CHECKLIST_LABEL
                          ] ?? checklist.tipo}

                          {checklist.motoristas?.nome
                            ? ` · ${checklist.motoristas.nome}`
                            : ''}
                        </p>

                        <p className="tabular mt-0.5 text-[10px] text-ink-faint">
                          {formatarDataHora(
                            checklist.data_conclusao ??
                              checklist.data_inicio
                          )}

                          {checklist.km !== null
                            ? ` · ${checklist.km.toLocaleString('pt-BR')} km`
                            : ''}
                        </p>
                      </div>

                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-ink-faint"
                        strokeWidth={1.75}
                      />
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </MobileShell>
  )
}
