import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowRight, Car, Truck } from 'lucide-react'

import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileChecklistClient } from '@/components/mobile/MobileChecklistClient'
import { ChecklistSubmissionRecovery } from '@/components/checklists/ChecklistSubmissionRecovery'
import {
  listarPerfisChecklistAutorizados,
} from '@/lib/actions/checklist-profile-access'
import { carregarOpcoesChecklistMobile } from '@/lib/actions/mobile-checklist-options'
import { resolveChecklistProfileFlow } from '@/lib/checklist-profile-flow'
import {
  groupsFromProfiles,
  resolveAuthorizedMobileGroup,
  resolveMobileChecklistEntry,
} from '@/lib/mobile-checklist-groups'
import { createClient } from '@/lib/supabase/server'
import { podeGerenciarUsuariosMobile } from '@/lib/actions/gestao-usuarios'
import { MobileAccountMenu } from '@/components/mobile/MobileAccountMenu'

interface Props {
  searchParams: Promise<{ veiculo?: string; perfil?: string; grupo?: string; rascunho?: string }>
}

function ProfileIcon({ code }: { code: string }) {
  if (code === 'cavalo' || code === 'carreta_p4') {
    return <Truck className="h-6 w-6" strokeWidth={1.75} />
  }

  return <Car className="h-6 w-6" strokeWidth={1.75} />
}

export default async function MobileNovoChecklistPage({ searchParams }: Props) {
  const { veiculo, perfil, grupo, rascunho } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: owner } = await supabase.from('usuarios_perfis').select('somente_mobile').eq('user_id', user.id).maybeSingle()
  const isMobileOnly = owner?.somente_mobile === true
  const perfis = await listarPerfisChecklistAutorizados()
  let available = perfis
  let selectedGroup: ReturnType<typeof groupsFromProfiles>[number] | undefined
  const canManageUsers = isMobileOnly ? await podeGerenciarUsuariosMobile() : false
  const menu = isMobileOnly ? <MobileAccountMenu canManageUsers={canManageUsers} /> : undefined
  if (isMobileOnly) {
    const groups = groupsFromProfiles(perfis)
    let entry: ReturnType<typeof resolveMobileChecklistEntry>
    try {
      entry = resolveMobileChecklistEntry(perfis, grupo)
    } catch {
      notFound()
    }
    if (entry.kind === 'selector') {
      return (
        <div className="flex min-h-screen flex-col bg-surface-muted">
          <MobileHeader
            title="Qual checklist deseja realizar?"
            subtitle="Selecione um grupo autorizado"
            backHref="/mobile"
            rightSlot={menu}
          />
          <div className="grid gap-3 px-4 py-4">
            {groups.map((item) => (
              <Link
                key={item.id}
                href={`/mobile/checklists/novo?grupo=${item.id}`}
                className="flex min-h-[96px] items-center gap-4 rounded-[10px] border border-line bg-white p-4 active:bg-surface-subtle"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[9px] bg-navy-50 text-navy-700">
                  <ProfileIcon code={item.profileCodes[0]} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-ink">{item.label}</span>
                  <span className="mt-1 block text-xs text-ink-muted">{item.description}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-ink-faint" />
              </Link>
            ))}
          </div>
        </div>
      )
    }

    if (entry.kind === 'blocked') {
      available = []
    } else {
      try {
        const authorized = resolveAuthorizedMobileGroup(perfis, entry.group.id, perfil)
        selectedGroup = authorized.group
        available = authorized.profiles
      } catch {
        notFound()
      }
    }
  }
  const fluxo = resolveChecklistProfileFlow(available, perfil)

  if (fluxo.kind === 'blocked') {
    return (
      <div className="flex min-h-screen flex-col bg-surface-muted">
        <MobileHeader
          title="Novo checklist"
          subtitle="Acesso operacional"
          backHref="/mobile"
          rightSlot={menu}
        />
        <div className="px-4 py-6">
          <div className="rounded-[9px] border border-state-danger/20 bg-white p-4">
            <h1 className="text-sm font-semibold text-ink">
              Nenhum perfil de checklist autorizado
            </h1>
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              Solicite ao administrador o acesso ao modulo Checklist e ao perfil
              operacional necessario.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (fluxo.kind === 'selector') {
    return (
      <div className="flex min-h-screen flex-col bg-surface-muted">
        <MobileHeader
          title={isMobileOnly ? 'Checklist Gol + Fiorino' : 'Qual checklist deseja realizar?'}
          subtitle={isMobileOnly ? 'Selecione Gol ou Fiorino' : 'Selecione um perfil autorizado'}
          backHref="/mobile"
          rightSlot={menu}
        />
        <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
          {available.map((item) => (
            <Link
              key={item.perfil_id}
              href={`/mobile/checklists/novo?${isMobileOnly ? `grupo=${selectedGroup?.id}&` : ''}perfil=${encodeURIComponent(item.perfil_codigo)}`}
              className="flex min-h-[112px] items-center gap-4 rounded-[10px] border border-line bg-white p-4 active:bg-surface-subtle"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[9px] bg-navy-50 text-navy-700">
                <ProfileIcon code={item.perfil_codigo} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink">
                  {item.perfil_nome}
                </span>
                <span className="tabular mt-1 block text-xs font-medium text-navy-700">
                  {item.template_codigo}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-ink-faint" />
            </Link>
          ))}
        </div>
      </div>
    )
  }

  const { veiculos, motoristas } = await carregarOpcoesChecklistMobile(
    fluxo.selected.perfil_codigo
  )

  return (
    <div className="flex min-h-screen flex-col">
      <MobileHeader
        title={isMobileOnly ? selectedGroup?.label ?? fluxo.selected.perfil_nome : fluxo.selected.perfil_nome}
        subtitle={`${fluxo.selected.template_codigo} · Preenchimento pelo celular`}
        backHref={isMobileOnly ? selectedGroup?.id === 'leves' ? `/mobile/checklists/novo?grupo=${selectedGroup.id}` : '/mobile' : perfis.length > 1 ? '/mobile/checklists/novo' : '/mobile'}
        rightSlot={menu}
      />
      <ChecklistSubmissionRecovery mobile />
      <MobileChecklistClient
        veiculos={veiculos as never}
        motoristas={motoristas as never}
        veiculoPreSelecionado={veiculo}
        userId={user.id}
        resumeId={rascunho}
        authorizedProfileCode={fluxo.selected.perfil_codigo}
      />
    </div>
  )
}
