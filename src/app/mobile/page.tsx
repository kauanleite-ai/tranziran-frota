import Link from 'next/link'

import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  History,
  LayoutDashboard,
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


  const [
    {
      data:
        perfil,
    },

    {
      count:
        veiculosAtivos,
    },

    {
      count:
        semBase,
    },

    {
      count:
        ocorrencias,
    },
  ] =
    await Promise.all([

      supabase
        .from(
          'usuarios_perfis'
        )
        .select(
          'nome, perfil'
        )
        .eq(
          'user_id',
          user?.id
        )
        .maybeSingle(),


      supabase
        .from(
          'veiculos'
        )
        .select(
          '*',
          {
            count:
              'exact',

            head:
              true,
          }
        )
        .eq(
          'status',
          'ativo'
        ),


      supabase
        .from(
          'veiculos'
        )
        .select(
          '*',
          {
            count:
              'exact',

            head:
              true,
          }
        )
        .eq(
          'status',
          'ativo'
        )
        .eq(
          'checklist_base_concluido',
          false
        ),


      supabase
        .from(
          'ocorrencias'
        )
        .select(
          '*',
          {
            count:
              'exact',

            head:
              true,
          }
        )
        .in(
          'status',
          [
            'aberta',
            'em_analise',
            'aguardando_manutencao',
          ]
        ),
    ])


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
    [
      'admin',
      'diretoria',
      'gestor',
      'coordenador',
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


            <div
              className="
                grid h-10 w-10
                shrink-0
                place-items-center
                rounded-full
                bg-navy-50
                text-sm
                font-semibold
                text-navy-800
              "
            >
              {
                primeiroNome
                  .charAt(0)
                  .toUpperCase()
              }
            </div>

          </div>

        </header>


        <div
          className="
            space-y-4
            px-4 py-4
            pb-6
          "
        >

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
                    Selecione o veículo, confirme o KM e execute a inspeção.
                  </p>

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
                Iniciar checklist

                <ArrowRight
                  className="h-4 w-4"
                  strokeWidth={1.75}
                />
              </Link>

            </div>

          </section>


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
                {ocorrencias ?? 0}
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