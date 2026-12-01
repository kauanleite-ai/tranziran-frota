import Link from 'next/link'
import {
  ArrowRight,
  CheckCircle2,
  ClipboardClock,
} from 'lucide-react'

import { listarChecklists } from '@/lib/actions/checklists'
import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileShell } from '@/components/system/mobile/MobileShell'
import { TIPO_CHECKLIST_LABEL } from '@/lib/constants'
import { listarVeiculosChecklistAutorizados } from '@/lib/actions/checklist-profile-access'

type ChecklistHistorico = {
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

export default async function MobileHistoricoPage() {
  const veiculos = await listarVeiculosChecklistAutorizados()
  const dados = await listarChecklists({
    veiculo_ids: veiculos.map((veiculo) => veiculo.id),
  }).catch(() => [])
  const todos = (dados ?? []) as unknown as ChecklistHistorico[]

  const historico = todos.filter(
    (checklist) =>
      checklist.status === 'concluido' ||
      checklist.status === 'cancelado'
  )

  return (
    <MobileShell>
      <div className="min-h-full bg-surface-muted">
        <MobileHeader
          title="Histórico"
          subtitle="Checklists já encerrados"
          backHref="/mobile/perfil"
        />

        <div className="px-4 py-4 pb-6">
          <section className="overflow-hidden rounded-[9px] border border-line bg-white">
            {historico.length === 0 ? (
              <div className="px-5 py-14 text-center">
                <ClipboardClock
                  className="mx-auto h-7 w-7 text-ink-faint"
                  strokeWidth={1.5}
                />

                <p className="mt-3 text-sm font-medium text-ink-secondary">
                  Nenhum checklist encerrado
                </p>

                <p className="mt-1 text-xs text-ink-muted">
                  Os checklists enviados aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line-soft">
                {historico.slice(0, 60).map((checklist) => (
                  <Link
                    key={checklist.id}
                    href={`/mobile/checklists/${checklist.id}`}
                    className="flex min-h-[68px] items-center gap-3 px-4 py-3 transition-colors active:bg-surface-subtle"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[7px] bg-state-ok-bg text-state-ok">
                      <CheckCircle2
                        className="h-4 w-4"
                        strokeWidth={1.75}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="tabular truncate text-sm font-semibold text-ink">
                        {checklist.veiculos?.placa ?? 'Veículo'}
                      </p>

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
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </MobileShell>
  )
}
