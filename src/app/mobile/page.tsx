import Link from 'next/link'
import { MobileChecklistDrafts } from '@/components/mobile/MobileChecklistDrafts'
import { redirect } from 'next/navigation'
import { groupsFromProfiles } from '@/lib/mobile-checklist-groups'
import { dividirIdsVeiculos } from '@/lib/dividir-ids-veiculos'
import {
  listarPerfisChecklistAutorizados,
  listarVeiculosChecklistAutorizados,
} from '@/lib/actions/checklist-profile-access'
import { podeGerenciarUsuariosMobile } from '@/lib/actions/gestao-usuarios'
import { MobileAccountMenu } from '@/components/mobile/MobileAccountMenu'
import { OfflineStatusBar } from '@/components/offline/OfflineStatusBar'
import { TIPO_CHECKLIST_LABEL } from '@/lib/constants'
import { carregarAcessoERP } from '@/lib/auth/entrada-erp'
import { perfilSolicitante } from '@/lib/entrada-erp'

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  History,
  LayoutDashboard,
  Plus,
  Search,
  Truck,
  UserRound,
} from 'lucide-react'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  MobileShell,
} from '@/components/system/mobile/MobileShell'

type RecentChecklist = {
  id: string
  tipo: string
  status: string
  data_inicio: string
  data_conclusao: string | null
  veiculos: {
    placa: string
    codigo_frota: string | null
  } | null
}

function formatMobileDate(value: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(value))
}


export default async function MobileHomePage() {

  const supabase =
    await createClient()


  const {
    data: {
      user,
    },
  } =
    await supabase
      .auth
      .getUser()

  if (!user) redirect('/login')

  const perfilResult = await supabase.from('usuarios_perfis').select('nome, perfil, somente_mobile')
    .eq('user_id', user.id).eq('ativo', true).maybeSingle()

  if (perfilResult.error || !perfilResult.data) {
    throw new Error('Não foi possível carregar o perfil mobile.')
  }

  const perfil = perfilResult.data
  const acesso = await carregarAcessoERP(supabase, user.id, perfil.perfil)
  if (acesso.filas.length && perfil.perfil !== 'admin') {
    redirect(acesso.filas.length === 1 ? acesso.filas[0].href : '/mobile/setores')
  }
  if (perfilSolicitante(perfil.perfil) && acesso.codigos.includes('checklist')) redirect('/mobile/checklists')
  const [authorizedProfiles, authorizedVehicles] = await Promise.all([
    listarPerfisChecklistAutorizados(), listarVeiculosChecklistAutorizados(),
  ])
  const groups = groupsFromProfiles(authorizedProfiles)
  const vehicleIds = authorizedVehicles.map((vehicle) => vehicle.id)
  const veiculosAtivos = authorizedVehicles.length
  const semBase = authorizedVehicles.filter(
    (vehicle) => !vehicle.checklist_base_concluido
  ).length
  const canManageUsers = perfil.somente_mobile
    ? await podeGerenciarUsuariosMobile()
    : false

  let ocorrencias: number | null = 0
  let recentChecklists: RecentChecklist[] = []
  let recentChecklistsError = false

  if (vehicleIds.length > 0) {
    // A conta administrativa tem centenas de veiculos: um unico .in() com
    // todos os UUIDs ultrapassa o tamanho de URL aceito por alguns gateways.
    // As consultas continuam restritas aos veiculos previamente autorizados.
    // O admin completo ja possui visibilidade global das linhas. Nao
    // precisa retransmitir as 556 placas como filtro em 8 requisicoes
    // separadas. Usuarios restritos continuam limitados aos IDs autorizados.
    const adminGlobal = perfil.perfil === 'admin' && !perfil.somente_mobile
    const lotes: Array<string[] | null> = adminGlobal
      ? [null]
      : dividirIdsVeiculos(vehicleIds)

    const resultados = await Promise.all(lotes.map(async (ids) => {
      const ocorrenciasQuery = supabase
        .from('ocorrencias')
        .select('id', { count: 'exact', head: true })
        .in('status', ['aberta', 'em_analise', 'aguardando_manutencao'])
      const checklistsQuery = supabase
        .from('checklists')
        .select(`
          id, tipo, status, data_inicio, data_conclusao,
          veiculos(placa, codigo_frota)
        `)
        .order('data_conclusao', { ascending: false, nullsFirst: false })
        .limit(5)

      const [ocorrenciasResult, checklistsResult] = await Promise.all([
        ids ? ocorrenciasQuery.in('veiculo_id', ids) : ocorrenciasQuery,
        ids ? checklistsQuery.in('veiculo_id', ids) : checklistsQuery,
      ])
      return { ocorrenciasResult, checklistsResult }
    }))

    const falhasOcorrencias = resultados.flatMap((resultado) =>
      resultado.ocorrenciasResult.error ? [resultado.ocorrenciasResult.error] : []
    )
    const falhasChecklists = resultados.flatMap((resultado) =>
      resultado.checklistsResult.error ? [resultado.checklistsResult.error] : []
    )
    if (falhasOcorrencias.length) {
      console.error('[trz-frota/mobile] Falha consultando ocorrencias:', falhasOcorrencias)
      ocorrencias = null
    } else {
      ocorrencias = resultados.reduce((soma, resultado) =>
        soma + (resultado.ocorrenciasResult.count ?? 0), 0
      )
    }
    if (falhasChecklists.length) {
      console.error('[trz-frota/mobile] Falha consultando checklists:', falhasChecklists)
      recentChecklistsError = true
    } else {
      recentChecklists = resultados
        .flatMap((resultado) => (resultado.checklistsResult.data ?? []) as unknown as RecentChecklist[])
        .sort((a, b) =>
          new Date(b.data_conclusao ?? 0).getTime() - new Date(a.data_conclusao ?? 0).getTime()
        )
        .slice(0, 5)
    }
  }


  const nome =
    perfil?.nome ||
    user?.email ||
    'Usuário'


  const primeiroNome =
    nome
      .trim()
      .split(/\s+/)[0] ||
    nome


  const perfilCodigo =
    perfil?.perfil ??
    ''


  const podeVerPainelAdmin =
    !perfil.somente_mobile &&
    [
      'admin',
      'diretoria',
      'gestor',
      'coordenador',
      'supervisor',
      'frota',
      'auditor',
      'manutencao',
    ]
      .includes(
        perfilCodigo
      )


  return (
    <MobileShell>

      <div
        className="
          min-h-full
          bg-surface-muted
        "
      >

        <header
          className="
            border-b
            border-line
            bg-white
            px-5
            pb-4
            pt-[max(16px,env(safe-area-inset-top))]
          "
        >

          <div
            className="
              flex items-center
              justify-between
              gap-4
            "
          >

            <div className="min-w-0">

              <p
                className="
                  text-xs
                  font-medium
                  text-ink-muted
                "
              >
                Tranziran Frota
              </p>


              <h1
                className="
                  mt-0.5
                  truncate
                  text-xl
                  font-semibold
                  tracking-[-0.03em]
                  text-ink
                "
              >
                Olá, {primeiroNome}
              </h1>

            </div>


            {perfil.somente_mobile ? (
              <MobileAccountMenu canManageUsers={canManageUsers} />
            ) : (
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy-50 text-sm font-semibold text-navy-800">
                {primeiroNome.charAt(0).toUpperCase()}
              </div>
            )}

          </div>

        </header>

        <OfflineStatusBar compact />

        {(ocorrencias === null || recentChecklistsError) && (
          <p role="alert" className="mx-4 mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-900">
            Os indicadores recentes nao puderam ser consultados. Voce pode iniciar um checklist normalmente.
          </p>
        )}

        <div
          className="
            space-y-4
            px-4 py-4
            pb-6
          "
        >

          {acesso.codigos.includes('checklist') && authorizedProfiles.length > 0 && (
            <MobileChecklistDrafts key={user.id} userId={user.id} vehicles={authorizedVehicles.map(({ id, placa }) => ({ id, placa }))} />
          )}

          {acesso.codigos.includes('checklist') && authorizedProfiles.length > 0 && (
          <section
            className="
              overflow-hidden
              rounded-[10px]
              border
              border-navy-100
              bg-white
            "
          >

            <div className="p-4">

              <div
                className="
                  flex items-start
                  gap-3
                "
              >

                <div
                  className="
                    grid h-10 w-10
                    shrink-0
                    place-items-center
                    rounded-[8px]
                    bg-navy-50
                    text-navy-700
                  "
                >
                  <ClipboardCheck
                    className="h-5 w-5"
                    strokeWidth={1.75}
                  />
                </div>


                <div className="min-w-0">

                  <p
                    className="
                      text-[11px]
                      font-semibold
                      uppercase
                      tracking-[0.08em]
                      text-ink-faint
                    "
                  >
                    Operação de campo
                  </p>


                  <h2
                    className="
                      mt-1
                      text-base
                      font-semibold
                      text-ink
                    "
                  >
                    Realizar checklist
                  </h2>


                  <p
                    className="
                      mt-1
                      text-xs
                      leading-relaxed
                      text-ink-muted
                    "
                  >
                    Selecione o veículo e execute a inspeção. Informe o KM quando aplicável.
                  </p>

                  {groups.length > 0 && (
                    <p className="mt-2 text-[10px] font-medium text-navy-700">
                      {groups.map((group) => group.label).join(' · ')}
                    </p>
                  )}

                </div>

              </div>


              <Link
                href="/mobile/checklists/novo"
                className="
                  mt-4
                  flex min-h-action
                  w-full
                  items-center
                  justify-center
                  gap-2
                  rounded-[8px]
                  bg-navy-800
                  px-4
                  text-sm
                  font-semibold
                  text-white
                  transition-colors
                  active:bg-navy-900
                "
              >
                <Plus
                  className="h-4 w-4"
                  strokeWidth={1.75}
                />

                Novo checklist

                <ArrowRight
                  className="h-4 w-4"
                  strokeWidth={1.75}
                />
              </Link>

            </div>

          </section>
          )}

          {acesso.codigos.includes('checklist') && (
          <section className="overflow-hidden rounded-[9px] border border-line bg-white">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">Atividade recente</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Placas e checklists do seu escopo.
                </p>
              </div>
              <Link href="/mobile/checklists" className="text-xs font-semibold text-navy-700">
                Ver todos
              </Link>
            </div>

            {recentChecklistsError ? (
              <p className="px-4 py-6 text-center text-xs text-ink-muted">
                Historico temporariamente indisponivel.
              </p>
            ) : recentChecklists.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-ink-muted">
                Nenhum checklist registrado neste escopo.
              </p>
            ) : (
              <div className="divide-y divide-line-soft">
                {recentChecklists.map((checklist) => (
                  <Link
                    key={checklist.id}
                    href={`/mobile/checklists/${checklist.id}`}
                    className="flex min-h-[64px] items-center gap-3 px-4 py-3 active:bg-surface-subtle"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-state-ok" strokeWidth={1.75} />
                    <span className="min-w-0 flex-1">
                      <span className="tabular block truncate text-sm font-semibold text-ink">
                        {checklist.veiculos?.placa ?? 'Veículo'}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-ink-muted">
                        {TIPO_CHECKLIST_LABEL[
                          checklist.tipo as keyof typeof TIPO_CHECKLIST_LABEL
                        ] ?? checklist.tipo}
                        {' · '}
                        {formatMobileDate(checklist.data_conclusao ?? checklist.data_inicio)}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ink-faint" />
                  </Link>
                ))}
              </div>
            )}
          </section>
          )}

          <section
            className="
              grid grid-cols-3
              overflow-hidden
              rounded-[9px]
              border border-line
              bg-white
            "
          >

            <div
              className="
                min-w-0
                border-r border-line
                px-3 py-3.5
              "
            >

              <Truck
                className="
                  h-4 w-4
                  text-ink-faint
                "
                strokeWidth={1.75}
              />


              <p
                className="
                  tabular
                  mt-2
                  text-xl
                  font-semibold
                  tracking-[-0.03em]
                  text-ink
                "
              >
                {veiculosAtivos ?? 0}
              </p>


              <p
                className="
                  mt-0.5
                  text-[10px]
                  leading-tight
                  text-ink-muted
                "
              >
                Veículos ativos
              </p>

            </div>


            <div
              className="
                min-w-0
                border-r border-line
                px-3 py-3.5
              "
            >

              <Search
                className="
                  h-4 w-4
                  text-state-warn
                "
                strokeWidth={1.75}
              />


              <p
                className="
                  tabular
                  mt-2
                  text-xl
                  font-semibold
                  tracking-[-0.03em]
                  text-state-warn
                "
              >
                {semBase ?? 0}
              </p>


              <p
                className="
                  mt-0.5
                  text-[10px]
                  leading-tight
                  text-ink-muted
                "
              >
                Sem base
              </p>

            </div>


            <div
              className="
                min-w-0
                px-3 py-3.5
              "
            >

              <AlertTriangle
                className="
                  h-4 w-4
                  text-state-danger
                "
                strokeWidth={1.75}
              />


              <p
                className="
                  tabular
                  mt-2
                  text-xl
                  font-semibold
                  tracking-[-0.03em]
                  text-state-danger
                "
              >
                {ocorrencias === null ? '—' : ocorrencias}
              </p>


              <p
                className="
                  mt-0.5
                  text-[10px]
                  leading-tight
                  text-ink-muted
                "
              >
                Ocorrências
              </p>

            </div>

          </section>


          <section
            className="
              overflow-hidden
              rounded-[9px]
              border border-line
              bg-white
            "
          >

            <div
              className="
                border-b border-line
                px-4 py-3
              "
            >

              <h2
                className="
                  text-sm
                  font-semibold
                  text-ink
                "
              >
                Acesso rápido
              </h2>

            </div>


            <div className="divide-y divide-line-soft">

              <Link
                href="/mobile/checklists/novo"
                className="
                  flex min-h-[68px]
                  items-center
                  gap-3
                  px-4 py-3
                  transition-colors
                  active:bg-surface-subtle
                "
              >

                <div
                  className="
                    grid h-9 w-9
                    shrink-0
                    place-items-center
                    rounded-[7px]
                    bg-navy-50
                    text-navy-700
                  "
                >
                  <ClipboardCheck
                    className="h-[18px] w-[18px]"
                    strokeWidth={1.75}
                  />
                </div>


                <div
                  className="
                    min-w-0
                    flex-1
                  "
                >

                  <p
                    className="
                      text-sm
                      font-semibold
                      text-ink
                    "
                  >
                    Novo checklist
                  </p>


                  <p
                    className="
                      mt-0.5
                      truncate
                      text-xs
                      text-ink-muted
                    "
                  >
                    Buscar veículo e iniciar inspeção
                  </p>

                </div>


                <ArrowRight
                  className="
                    h-4 w-4
                    shrink-0
                    text-ink-faint
                  "
                  strokeWidth={1.75}
                />

              </Link>


              <Link
                href="/mobile/historico"
                className="
                  flex min-h-[68px]
                  items-center
                  gap-3
                  px-4 py-3
                  transition-colors
                  active:bg-surface-subtle
                "
              >

                <div
                  className="
                    grid h-9 w-9
                    shrink-0
                    place-items-center
                    rounded-[7px]
                    bg-surface-muted
                    text-ink-muted
                  "
                >
                  <History
                    className="h-[18px] w-[18px]"
                    strokeWidth={1.75}
                  />
                </div>


                <div
                  className="
                    min-w-0
                    flex-1
                  "
                >

                  <p
                    className="
                      text-sm
                      font-semibold
                      text-ink
                    "
                  >
                    Histórico enviado
                  </p>


                  <p
                    className="
                      mt-0.5
                      truncate
                      text-xs
                      text-ink-muted
                    "
                  >
                    Consultar checklists já concluídos
                  </p>

                </div>


                <ArrowRight
                  className="
                    h-4 w-4
                    shrink-0
                    text-ink-faint
                  "
                  strokeWidth={1.75}
                />

              </Link>


              {
                podeVerPainelAdmin &&
                (
                  <Link
                    href="/dashboard"
                    className="
                      flex min-h-[68px]
                      items-center
                      gap-3
                      px-4 py-3
                      transition-colors
                      active:bg-surface-subtle
                    "
                  >

                    <div
                      className="
                        grid h-9 w-9
                        shrink-0
                        place-items-center
                        rounded-[7px]
                        bg-surface-muted
                        text-ink-muted
                      "
                    >
                      <LayoutDashboard
                        className="h-[18px] w-[18px]"
                        strokeWidth={1.75}
                      />
                    </div>


                    <div
                      className="
                        min-w-0
                        flex-1
                      "
                    >

                      <p
                        className="
                          text-sm
                          font-semibold
                          text-ink
                        "
                      >
                        Painel administrativo
                      </p>


                      <p
                        className="
                          mt-0.5
                          truncate
                          text-xs
                          text-ink-muted
                        "
                      >
                        Abrir o ambiente completo
                      </p>

                    </div>


                    <ArrowRight
                      className="
                        h-4 w-4
                        shrink-0
                        text-ink-faint
                      "
                      strokeWidth={1.75}
                    />

                  </Link>
                )
              }

            </div>

          </section>


          <section
            className="
              flex items-center
              gap-3
              rounded-[9px]
              border border-line
              bg-white
              px-4 py-3
            "
          >

            <UserRound
              className="
                h-4 w-4
                shrink-0
                text-ink-faint
              "
              strokeWidth={1.75}
            />


            <div className="min-w-0">

              <p
                className="
                  truncate
                  text-xs
                  font-medium
                  text-ink-secondary
                "
              >
                {nome}
              </p>


              <p
                className="
                  mt-0.5
                  text-[10px]
                  capitalize
                  text-ink-faint
                "
              >
                {
                  perfilCodigo
                    .replaceAll(
                      '_',
                      ' '
                    ) ||
                  'usuário'
                }
              </p>

            </div>

          </section>

        </div>

      </div>

    </MobileShell>
  )
}
