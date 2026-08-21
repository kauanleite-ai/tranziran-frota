'use client'

import {
  useMemo,
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  AlertTriangle,
  CheckCircle2,
  History,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Truck,
} from 'lucide-react'

import {
  atribuirPerfilChecklistVeiculo,
  type ConfiguracaoPerfisChecklist,
} from '@/lib/actions/perfis-checklist'

import {
  useToast,
} from '@/components/ui/Toast'


interface Props {
  dados:
    ConfiguracaoPerfisChecklist
}


type FiltroPerfil =
  | 'todos'
  | 'sem_perfil'
  | 'nucleo'
  | 'fora_nucleo'


function formatarData(
  valor: string
) {
  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      dateStyle:
        'short',

      timeStyle:
        'short',

      timeZone:
        'America/Sao_Paulo',
    }
  ).format(
    new Date(valor)
  )
}


function nomeLayout(
  codigo: string | null
) {
  switch (codigo) {
    case 'cavalo':
      return 'Cavalo'

    case 'carreta':
      return 'Carreta'

    case 'veiculo_leve':
      return 'Veículo leve'

    case 'utilitario':
      return 'Utilitário'

    case 'padrao':
      return 'Padrão'

    default:
      return '—'
  }
}


export function PerfisChecklistCliente({
  dados,
}: Props) {
  const router =
    useRouter()


  const {
    success,
    error:
      toastError,
  } =
    useToast()


  const [
    busca,
    setBusca,
  ] =
    useState('')


  const [
    filtro,
    setFiltro,
  ] =
    useState<FiltroPerfil>(
      'todos'
    )


  const [
    selecoes,
    setSelecoes,
  ] =
    useState<
      Record<
        string,
        string
      >
    >(
      () =>
        Object.fromEntries(
          dados.veiculos.map(
            (veiculo) => [
              veiculo.id,
              veiculo
                .checklist_perfil_id ??
              '',
            ]
          )
        )
    )


  const [
    salvandoId,
    setSalvandoId,
  ] =
    useState<
      string |
      null
    >(
      null
    )


  const [
    perfisLocais,
    setPerfisLocais,
  ] =
    useState<
      Record<
        string,
        string
      >
    >(
      () =>
        Object.fromEntries(
          dados.veiculos.map(
            (veiculo) => [
              veiculo.id,
              veiculo
                .checklist_perfil_id ??
              '',
            ]
          )
        )
    )


  const veiculosFiltrados =
    useMemo(
      () => {
        const termo =
          busca
            .trim()
            .toLocaleLowerCase(
              'pt-BR'
            )


        return dados
          .veiculos
          .filter(
            (veiculo) => {
              const matchBusca =
                !termo ||
                veiculo.placa
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  ) ||
                (
                  veiculo.codigo_frota ??
                  ''
                )
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  ) ||
                (
                  veiculo.fabricante ??
                  ''
                )
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  ) ||
                (
                  veiculo.modelo ??
                  ''
                )
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  )


              const perfilAtual =
                perfisLocais[
                  veiculo.id
                ]


              const perfilOpcao =
                dados.perfis.find(
                  (perfil) =>
                    perfil.id ===
                    perfilAtual
                )


              const ehNucleo =
                Boolean(
                  perfilOpcao
                )


              const matchFiltro =
                filtro ===
                  'todos' ||
                (
                  filtro ===
                    'sem_perfil' &&
                  !perfilAtual
                ) ||
                (
                  filtro ===
                    'nucleo' &&
                  perfilAtual &&
                  ehNucleo
                ) ||
                (
                  filtro ===
                    'fora_nucleo' &&
                  perfilAtual &&
                  !ehNucleo
                )


              return (
                matchBusca &&
                matchFiltro
              )
            }
          )
      },
      [
        busca,
        dados.perfis,
        dados.veiculos,
        filtro,
        perfisLocais,
      ]
    )


  async function salvarPerfil(
    veiculoId:
      string
  ) {
    const valor =
      selecoes[
        veiculoId
      ] ??
      ''


    const atual =
      perfisLocais[
        veiculoId
      ] ??
      ''


    if (valor === atual) {
      return
    }


    setSalvandoId(
      veiculoId
    )


    try {
      await atribuirPerfilChecklistVeiculo({
        veiculoId,

        perfilId:
          valor ||
          null,

        motivo:
          atual
            ? 'Alteração administrativa de perfil de checklist.'
            : 'Configuração inicial explícita de perfil de checklist.',
      })


      setPerfisLocais(
        (estado) => ({
          ...estado,

          [veiculoId]:
            valor,
        })
      )


      success(
        valor
          ? 'Perfil atualizado. O novo perfil exigirá novo checklist inicial.'
          : 'Perfil removido. Novos checklists ficam indisponíveis até nova configuração.'
      )


      router.refresh()
    } catch (error) {
      toastError(
        error instanceof Error
          ? error.message
          : 'Erro ao atualizar perfil.'
      )


      setSelecoes(
        (estado) => ({
          ...estado,

          [veiculoId]:
            atual,
        })
      )
    } finally {
      setSalvandoId(
        null
      )
    }
  }


  return (
    <main className="flex-1 space-y-6 p-4 md:p-6">

      <section className="grid gap-3 md:grid-cols-4">

        <Metric
          label="Perfis estruturais OK"
          value={`${dados.diagnostico.perfis_ok}/4`}
          ok={
            dados
              .diagnostico
              .estrutura_pronta
          }
        />


        <Metric
          label="Veículos ativos"
          value={
            String(
              dados
                .veiculos
                .filter(
                  (veiculo) =>
                    veiculo.status ===
                    'ativo'
                )
                .length
            )
          }
        />


        <Metric
          label="Sem perfil"
          value={
            String(
              dados
                .diagnostico
                .veiculos_ativos_sem_perfil
            )
          }
          warning={
            dados
              .diagnostico
              .veiculos_ativos_sem_perfil >
            0
          }
        />


        <Metric
          label="Perfil fora do núcleo"
          value={
            String(
              dados
                .diagnostico
                .veiculos_ativos_perfil_fora_nucleo
            )
          }
          warning={
            dados
              .diagnostico
              .veiculos_ativos_perfil_fora_nucleo >
            0
          }
        />

      </section>


      <section>

        <div className="mb-3">

          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-ink-faint">
            Arquitetura
          </p>

          <h2 className="mt-1 text-base font-semibold text-ink">
            Perfis operacionais
          </h2>

          <p className="mt-1 text-xs text-ink-muted">
            Template, controlador e layout são exibidos para conferência estrutural. A associação do veículo é sempre manual.
          </p>

        </div>


        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">

          {
            dados
              .diagnostico
              .perfis
              .map(
                (perfil) => (

                  <article
                    key={
                      perfil.codigo
                    }
                    className={
                      perfil.ok
                        ? 'rounded-[10px] border border-emerald-200 bg-white p-4'
                        : 'rounded-[10px] border border-red-200 bg-red-50/30 p-4'
                    }
                  >

                    <div className="flex items-start justify-between gap-3">

                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {
                            perfil
                              .perfil_nome ??
                            perfil.codigo
                          }
                        </p>

                        <p className="mt-0.5 font-mono text-[10px] text-ink-faint">
                          {perfil.codigo}
                        </p>
                      </div>


                      {
                        perfil.ok
                          ? (
                              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                            )
                          : (
                              <AlertTriangle className="h-5 w-5 text-red-600" />
                            )
                      }

                    </div>


                    <dl className="mt-4 space-y-2 text-xs">

                      <Info
                        label="Template"
                        value={
                          perfil
                            .template_codigo ??
                          'Não configurado'
                        }
                        expected={
                          perfil
                            .template_esperado
                        }
                      />


                      <Info
                        label="Controlador"
                        value={
                          perfil
                            .controlador_codigo ??
                          'Não configurado'
                        }
                        expected={
                          perfil
                            .controlador_esperado
                        }
                      />


                      <Info
                        label="Layout"
                        value={
                          nomeLayout(
                            perfil
                              .layout_mobile
                          )
                        }
                        expected={
                          nomeLayout(
                            perfil
                              .layout_esperado
                          )
                        }
                      />


                      <Info
                        label="Contextos ativos"
                        value={
                          String(
                            perfil
                              .contextos_ativos
                          )
                        }
                      />


                      <Info
                        label="Intervalo"
                        value={
                          perfil
                            .intervalo_dias
                            ? `${perfil.intervalo_dias} dias`
                            : '—'
                        }
                      />


                      <Info
                        label="Veículos ativos"
                        value={
                          String(
                            perfil
                              .veiculos_ativos
                          )
                        }
                      />

                    </dl>

                  </article>
                )
              )
          }

        </div>

      </section>


      <section className="rounded-[10px] border border-line bg-white">

        <header className="border-b border-line p-4">

          <div className="flex items-center gap-2">

            <Truck className="h-4 w-4 text-ink-secondary" />

            <h2 className="text-sm font-semibold text-ink">
              Associação veículo → perfil
            </h2>

          </div>


          <p className="mt-1 text-xs text-ink-muted">
            Nenhum perfil é sugerido automaticamente por tipo, modelo, fabricante ou placa.
          </p>


          <div className="mt-4 grid gap-2 md:grid-cols-[1fr_220px]">

            <div className="relative">

              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />

              <input
                type="search"
                value={busca}
                onChange={
                  (event) =>
                    setBusca(
                      event
                        .target
                        .value
                    )
                }
                placeholder="Buscar placa, frota, fabricante ou modelo"
                className="h-10 w-full rounded-[8px] border border-line bg-white pl-9 pr-3 text-sm"
              />

            </div>


            <select
              value={filtro}
              onChange={
                (event) =>
                  setFiltro(
                    event
                      .target
                      .value as
                    FiltroPerfil
                  )
              }
              className="h-10 rounded-[8px] border border-line bg-white px-3 text-sm"
            >
              <option value="todos">
                Todos
              </option>

              <option value="sem_perfil">
                Sem perfil
              </option>

              <option value="nucleo">
                Perfil V2
              </option>

              <option value="fora_nucleo">
                Fora do núcleo V2
              </option>
            </select>

          </div>

        </header>


        <div className="divide-y divide-line-soft">

          {
            veiculosFiltrados.length ===
              0
              ? (
                  <div className="px-4 py-12 text-center text-sm text-ink-muted">
                    Nenhum veículo encontrado.
                  </div>
                )
              : veiculosFiltrados.map(
                  (veiculo) => {
                    const atual =
                      perfisLocais[
                        veiculo.id
                      ] ??
                      ''


                    const selecionado =
                      selecoes[
                        veiculo.id
                      ] ??
                      ''


                    const perfilAtual =
                      dados
                        .perfis
                        .find(
                          (perfil) =>
                            perfil.id ===
                            atual
                        )


                    const perfilLegado =
                      atual &&
                      !perfilAtual


                    const alterado =
                      selecionado !==
                      atual


                    return (
                      <div
                        key={
                          veiculo.id
                        }
                        className="grid gap-3 px-4 py-4 lg:grid-cols-[minmax(220px,1fr)_minmax(240px,340px)_120px]"
                      >

                        <div>

                          <div className="flex flex-wrap items-center gap-2">

                            <p className="font-semibold tabular text-ink">
                              {veiculo.placa}
                            </p>


                            {
                              !atual && (
                                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                  Sem perfil
                                </span>
                              )
                            }


                            {
                              perfilLegado && (
                                <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                  Fora do núcleo V2
                                </span>
                              )
                            }


                            {
                              perfilAtual && (
                                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  Configurado
                                </span>
                              )
                            }

                          </div>


                          <p className="mt-1 text-xs text-ink-secondary">
                            {
                              [
                                veiculo
                                  .codigo_frota
                                  ? `Frota ${veiculo.codigo_frota}`
                                  : null,

                                veiculo.fabricante,

                                veiculo.modelo,

                                veiculo.tipo,
                              ]
                                .filter(
                                  Boolean
                                )
                                .join(
                                  ' · '
                                )
                            }
                          </p>


                          {
                            perfilLegado && (
                              <p className="mt-1 text-[10px] text-red-600">
                                Perfil atual não pertence aos quatro perfis oficiais desta fase.
                              </p>
                            )
                          }

                        </div>


                        <div>

                          <label className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                            Perfil de Checklist
                          </label>


                          <select
                            value={
                              selecionado
                            }
                            onChange={
                              (event) =>
                                setSelecoes(
                                  (estado) => ({
                                    ...estado,

                                    [veiculo.id]:
                                      event
                                        .target
                                        .value,
                                  })
                                )
                            }
                            className="mt-1.5 h-10 w-full rounded-[8px] border border-line bg-white px-3 text-sm"
                          >

                            {
                              perfilLegado && (
                                <option
                                  value={atual}
                                  disabled
                                >
                                  Perfil atual fora do núcleo V2
                                </option>
                              )
                            }


                            <option value="">
                              Sem perfil
                            </option>


                            {
                              dados
                                .perfis
                                .map(
                                  (perfil) => (
                                    <option
                                      key={
                                        perfil.id
                                      }
                                      value={
                                        perfil.id
                                      }
                                    >
                                      {perfil.nome}
                                    </option>
                                  )
                                )
                            }

                          </select>

                        </div>


                        <div className="flex items-end">

                          <button
                            type="button"
                            disabled={
                              !alterado ||
                              salvandoId ===
                                veiculo.id
                            }
                            onClick={() =>
                              salvarPerfil(
                                veiculo.id
                              )
                            }
                            className="flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-navy-700 px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                          >

                            <Save className="h-4 w-4" />


                            {
                              salvandoId ===
                                veiculo.id
                                ? 'Salvando'
                                : 'Salvar'
                            }

                          </button>

                        </div>

                      </div>
                    )
                  }
                )
          }

        </div>

      </section>


      <section className="rounded-[10px] border border-blue-200 bg-blue-50 p-4">

        <div className="flex gap-3">

          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />

          <div>

            <h2 className="text-sm font-semibold text-blue-950">
              Troca de perfil invalida a base anterior
            </h2>

            <p className="mt-1 text-xs leading-5 text-blue-900">
              Depois de uma troca de perfil, o veículo volta a exigir checklist inicial e as 10 fotos-base do novo perfil. Checklists históricos permanecem vinculados ao perfil e template utilizados no momento em que foram concluídos.
            </p>

          </div>

        </div>

      </section>


      <section className="overflow-hidden rounded-[10px] border border-line bg-white">

        <header className="border-b border-line p-4">

          <div className="flex items-center gap-2">

            <History className="h-4 w-4 text-ink-secondary" />

            <h2 className="text-sm font-semibold text-ink">
              Histórico de alterações
            </h2>

          </div>


          <p className="mt-1 text-xs text-ink-muted">
            Últimas 50 alterações de perfil.
          </p>

        </header>


        {
          dados.historico.length ===
            0
            ? (
                <div className="px-4 py-10 text-center text-xs text-ink-muted">
                  Nenhuma alteração de perfil registrada.
                </div>
              )
            : (
                <div className="divide-y divide-line-soft">

                  {
                    dados.historico.map(
                      (item) => (
                        <div
                          key={
                            item.id
                          }
                          className="grid gap-1 px-4 py-3 md:grid-cols-[150px_1fr_170px]"
                        >

                          <p className="font-semibold tabular text-ink">
                            {item.placa}
                          </p>


                          <div className="text-xs">

                            <p className="text-ink-secondary">
                              {
                                item
                                  .perfil_anterior_nome ??
                                'Sem perfil'
                              }
                              {' → '}
                              {
                                item
                                  .perfil_novo_nome ??
                                'Sem perfil'
                              }
                            </p>


                            {
                              item.motivo && (
                                <p className="mt-0.5 text-[10px] text-ink-faint">
                                  {item.motivo}
                                </p>
                              )
                            }

                          </div>


                          <p className="text-[10px] tabular text-ink-faint md:text-right">
                            {
                              formatarData(
                                item.alterado_em
                              )
                            }
                          </p>

                        </div>
                      )
                    )
                  }

                </div>
              )
        }

      </section>

    </main>
  )
}


function Metric({
  label,
  value,
  ok = false,
  warning = false,
}: {
  label: string
  value: string
  ok?: boolean
  warning?: boolean
}) {
  const classes =
    ok
      ? 'border-emerald-200 bg-emerald-50'
      : warning
        ? 'border-amber-200 bg-amber-50'
        : 'border-line bg-white'


  return (
    <article
      className={`rounded-[10px] border p-4 ${classes}`}
    >

      <p className="text-[9px] font-bold uppercase tracking-[0.07em] text-ink-faint">
        {label}
      </p>

      <p className="mt-1 text-2xl font-bold tabular text-ink">
        {value}
      </p>

    </article>
  )
}


function Info({
  label,
  value,
  expected,
}: {
  label: string
  value: string
  expected?: string
}) {
  const divergente =
    expected !== undefined &&
    value !== expected


  return (
    <div className="flex items-start justify-between gap-3">

      <dt className="text-ink-faint">
        {label}
      </dt>

      <dd
        className={
          divergente
            ? 'text-right font-semibold text-red-700'
            : 'text-right font-semibold text-ink-secondary'
        }
      >
        {value}
      </dd>

    </div>
  )
}