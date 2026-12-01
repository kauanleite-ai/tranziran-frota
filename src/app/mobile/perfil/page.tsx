import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  ArrowRight,
  ClipboardClock,
  LayoutDashboard,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileSignOutButton } from '@/components/mobile/MobileSignOutButton'
import { MobileShell } from '@/components/system/mobile/MobileShell'

export default async function MobilePerfilPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: perfil } = await supabase
    .from('usuarios_perfis')
    .select('nome, perfil, ativo, somente_mobile')
    .eq('user_id', user.id)
    .maybeSingle()

  const nome =
    perfil?.nome ||
    user.email ||
    'Usuário'

  const perfilCodigo =
    perfil?.perfil ||
    'usuario'

  const perfilLabel = perfilCodigo
    .replaceAll('_', ' ')
    .replace(
      /\b\w/g,
      (letra: string) => letra.toUpperCase()
    )

  const podeAbrirDesktop =
    perfilCodigo !== 'motorista' && perfil?.somente_mobile !== true

  let podeVerHistorico = true
  if (perfil?.somente_mobile) {
    const { data: checklistModule } = await supabase.from('modulos').select('id').eq('codigo', 'checklist').maybeSingle()
    const { data: checklistGrant } = checklistModule ? await supabase.from('usuario_modulos').select('pode_visualizar').eq('user_id', user.id).eq('modulo_id', checklistModule.id).eq('ativo', true).maybeSingle() : { data: null }
    podeVerHistorico = checklistGrant?.pode_visualizar === true
  }

  return (
    <MobileShell>
      <div className="min-h-full bg-surface-muted">
        <MobileHeader
          title="Perfil"
          subtitle="Conta e acesso operacional"
        />

        <div className="space-y-3 px-4 py-4 pb-6">
          <section className="rounded-[9px] border border-line bg-white p-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-navy-50 text-navy-800">
                <UserRound
                  className="h-5 w-5"
                  strokeWidth={1.75}
                />
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-semibold text-ink">
                  {nome}
                </h2>

                <p className="mt-0.5 truncate text-xs text-ink-muted">
                  {user.email ?? 'Sem e-mail'}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-[8px] border border-line">
              <div className="border-r border-line px-3 py-3">
                <p className="text-[10px] uppercase tracking-[0.06em] text-ink-faint">
                  Perfil
                </p>

                <p className="mt-1 text-xs font-semibold text-ink-secondary">
                  {perfilLabel}
                </p>
              </div>

              <div className="px-3 py-3">
                <p className="text-[10px] uppercase tracking-[0.06em] text-ink-faint">
                  Conta
                </p>

                <p
                  className={`mt-1 inline-flex items-center gap-1.5 text-xs font-semibold ${
                    perfil?.ativo === false
                      ? 'text-state-danger'
                      : 'text-state-ok'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      perfil?.ativo === false
                        ? 'bg-state-danger'
                        : 'bg-state-ok'
                    }`}
                  />

                  {perfil?.ativo === false
                    ? 'Inativa'
                    : 'Ativa'}
                </p>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-[9px] border border-line bg-white">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">
                Acessos
              </h2>
            </div>

            <div className="divide-y divide-line-soft">
              {podeVerHistorico && <Link
                href="/mobile/historico"
                className="flex min-h-[64px] items-center gap-3 px-4 py-3 active:bg-surface-subtle"
              >
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[7px] bg-surface-muted text-ink-muted">
                  <ClipboardClock
                    className="h-4 w-4"
                    strokeWidth={1.75}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">
                    Histórico enviado
                  </p>

                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    Consultar checklists concluídos
                  </p>
                </div>

                <ArrowRight
                  className="h-4 w-4 text-ink-faint"
                  strokeWidth={1.75}
                />
              </Link>}

              {podeAbrirDesktop && (
                <Link
                  href="/dashboard"
                  className="flex min-h-[64px] items-center gap-3 px-4 py-3 active:bg-surface-subtle"
                >
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[7px] bg-navy-50 text-navy-700">
                    <LayoutDashboard
                      className="h-4 w-4"
                      strokeWidth={1.75}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">
                      Painel administrativo
                    </p>

                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      Abrir ambiente desktop
                    </p>
                  </div>

                  <ArrowRight
                    className="h-4 w-4 text-ink-faint"
                    strokeWidth={1.75}
                  />
                </Link>
              )}
            </div>
          </section>

          <div className="flex items-start gap-2.5 rounded-[8px] border border-navy-100 bg-navy-50 px-4 py-3">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-navy-700"
              strokeWidth={1.75}
            />

            <p className="text-xs leading-relaxed text-navy-700">
              Os acessos e permissões desta conta são controlados pela administração do Tranziran Frota.
            </p>
          </div>

          <MobileSignOutButton />
        </div>
      </div>
    </MobileShell>
  )
}
