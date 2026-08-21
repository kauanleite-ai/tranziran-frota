'use client'

import {
  FormEvent,
  useMemo,
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Wrench,
} from 'lucide-react'

import {
  alterarStatusCatalogoManutencao,
  salvarAreaManutencao,
  salvarCausaManutencao,
  salvarDefeitoManutencao,
  salvarGrupoManutencao,
  salvarOrigemManutencao,
  salvarServicoManutencao,
} from '@/lib/actions/manutencao-catalogo'

import type {
  CatalogoArea,
  CatalogoCausa,
  CatalogoDefeito,
  CatalogoGrupo,
  CatalogoManutencao,
  CatalogoOrigemOS,
  CatalogoServico,
  TipoCatalogoManutencao,
} from '@/types/manutencao-catalogo'


type Aba =
  | 'grupos'
  | 'defeitos'
  | 'servicos'
  | 'causas'
  | 'areas'
  | 'origens'


type RegistroCatalogo =
  | CatalogoGrupo
  | CatalogoDefeito
  | CatalogoServico
  | CatalogoCausa
  | CatalogoArea
  | CatalogoOrigemOS


interface Props {
  catalogo:
    CatalogoManutencao

  podeCriar:
    boolean

  podeEditar:
    boolean
}


const ABAS: Array<{
  id: Aba
  label: string
  descricao: string
}> = [
  {
    id:
      'grupos',

    label:
      'Sistemas / Grupos',

    descricao:
      'Motor, freios, suspensão, elétrica e demais conjuntos.',
  },

  {
    id:
      'defeitos',

    label:
      'Defeitos',

    descricao:
      'Falhas e problemas identificados nos veículos.',
  },

  {
    id:
      'servicos',

    label:
      'Serviços',

    descricao:
      'Serviços que podem ser executados pela manutenção.',
  },

  {
    id:
      'causas',

    label:
      'Causas',

    descricao:
      'Causas técnicas identificadas durante o diagnóstico.',
  },

  {
    id:
      'areas',

    label:
      'Áreas',

    descricao:
      'Áreas ou especialidades responsáveis pela execução.',
  },

  {
    id:
      'origens',

    label:
      'Origens de OS',

    descricao:
      'De onde uma Ordem de Serviço pode ser originada.',
  },
]


export function CatalogoManutencaoCliente({
  catalogo,
  podeCriar,
  podeEditar,
}: Props) {
  const router =
    useRouter()

  const [
    aba,
    setAba,
  ] =
    useState<Aba>(
      'grupos'
    )

  const [
    busca,
    setBusca,
  ] =
    useState('')

  const [
    editandoId,
    setEditandoId,
  ] =
    useState<string | null>(
      null
    )

  const [
    nome,
    setNome,
  ] =
    useState('')

  const [
    descricao,
    setDescricao,
  ] =
    useState('')

  const [
    grupoId,
    setGrupoId,
  ] =
    useState('')

  const [
    impeditivo,
    setImpeditivo,
  ] =
    useState(false)

  const [
    tempo,
    setTempo,
  ] =
    useState('')

  const [
    ordem,
    setOrdem,
  ] =
    useState('0')

  const [
    salvando,
    setSalvando,
  ] =
    useState(false)

  const [
    erro,
    setErro,
  ] =
    useState<string | null>(
      null
    )

  const [
    sucesso,
    setSucesso,
  ] =
    useState<string | null>(
      null
    )


  const gruposAtivos =
    catalogo.grupos.filter(
      (grupo) =>
        grupo.ativo
    )


  const grupoMap =
    useMemo(
      () =>
        new Map(
          catalogo.grupos.map(
            (grupo) => [
              grupo.id,
              grupo.nome,
            ]
          )
        ),
      [
        catalogo.grupos,
      ]
    )


  const registros:
    RegistroCatalogo[] =
    useMemo(
      () => {
        switch (aba) {
          case 'grupos':
            return catalogo.grupos

          case 'defeitos':
            return catalogo.defeitos

          case 'servicos':
            return catalogo.servicos

          case 'causas':
            return catalogo.causas

          case 'areas':
            return catalogo.areas

          case 'origens':
            return catalogo.origens
        }
      },
      [
        aba,
        catalogo,
      ]
    )


  const registrosFiltrados =
    useMemo(
      () => {
        const termo =
          busca
            .trim()
            .toLowerCase()

        if (!termo) {
          return registros
        }

        return registros.filter(
          (registro) => {
            const texto = [
              registro.nome,
              registro.descricao ??
                '',
              'codigo' in
              registro
                ? registro.codigo
                : '',
            ]
              .join(' ')
              .toLowerCase()

            return texto.includes(
              termo
            )
          }
        )
      },
      [
        busca,
        registros,
      ]
    )


  function limparFormulario() {
    setEditandoId(
      null
    )

    setNome('')
    setDescricao('')
    setGrupoId('')
    setImpeditivo(
      false
    )
    setTempo('')
    setOrdem('0')
    setErro(null)
    setSucesso(null)
  }


  function trocarAba(
    novaAba: Aba
  ) {
    setAba(
      novaAba
    )

    setBusca('')

    limparFormulario()
  }


  function editar(
    registro:
      RegistroCatalogo
  ) {
    if (!podeEditar) {
      return
    }

    setEditandoId(
      registro.id
    )

    setNome(
      registro.nome
    )

    setDescricao(
      registro.descricao ??
        ''
    )

    setGrupoId('')

    setImpeditivo(
      false
    )

    setTempo('')

    setOrdem('0')

    if (
      'grupo_id' in
      registro
    ) {
      setGrupoId(
        registro.grupo_id ??
          ''
      )
    }

    if (
      'impeditivo' in
      registro
    ) {
      setImpeditivo(
        registro.impeditivo
      )
    }

    if (
      'tempo_padrao_minutos' in
      registro
    ) {
      setTempo(
        registro.tempo_padrao_minutos ==
          null
          ? ''
          : String(
              registro.tempo_padrao_minutos
            )
      )
    }

    if (
      'ordem' in
      registro
    ) {
      setOrdem(
        String(
          registro.ordem
        )
      )
    }

    setErro(null)
    setSucesso(null)
  }


  function tipoAtual():
  TipoCatalogoManutencao {
    switch (aba) {
      case 'grupos':
        return 'grupo'

      case 'defeitos':
        return 'defeito'

      case 'servicos':
        return 'servico'

      case 'causas':
        return 'causa'

      case 'areas':
        return 'area'

      case 'origens':
        return 'origem'
    }
  }


  function detalheRegistro(
    registro:
      RegistroCatalogo
  ) {
    if (
      'codigo' in
      registro
    ) {
      return registro.automatico
        ? `${registro.codigo} · automática`
        : registro.codigo
    }

    if (
      'grupo_id' in
      registro &&
      registro.grupo_id
    ) {
      const grupo =
        grupoMap.get(
          registro.grupo_id
        )

      if (
        'tempo_padrao_minutos' in
          registro &&
        registro.tempo_padrao_minutos
      ) {
        return `${grupo ?? 'Grupo'} · ${registro.tempo_padrao_minutos} min`
      }

      return grupo ??
        'Grupo não identificado'
    }

    if (
      'ordem' in
      registro
    ) {
      return `Ordem ${registro.ordem}`
    }

    return null
  }


  async function handleSalvar(
    event:
      FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    setErro(null)
    setSucesso(null)
    setSalvando(true)

    try {
      switch (aba) {
        case 'grupos':
          await salvarGrupoManutencao({
            id:
              editandoId,

            nome,

            descricao,

            ordem:
              Number(
                ordem || 0
              ),
          })

          break

        case 'defeitos':
          await salvarDefeitoManutencao({
            id:
              editandoId,

            grupo_id:
              grupoId,

            nome,

            descricao,

            impeditivo,
          })

          break

        case 'servicos':
          await salvarServicoManutencao({
            id:
              editandoId,

            grupo_id:
              grupoId,

            nome,

            descricao,

            tempo_padrao_minutos:
              tempo
                ? Number(
                    tempo
                  )
                : null,
          })

          break

        case 'causas':
          await salvarCausaManutencao({
            id:
              editandoId,

            grupo_id:
              grupoId ||
              null,

            nome,

            descricao,
          })

          break

        case 'areas':
          await salvarAreaManutencao({
            id:
              editandoId,

            nome,

            descricao,
          })

          break

        case 'origens':
          await salvarOrigemManutencao({
            id:
              editandoId,

            nome,

            descricao,
          })

          break
      }

      setSucesso(
        editandoId
          ? 'Cadastro atualizado.'
          : 'Cadastro criado.'
      )

      setEditandoId(
        null
      )

      setNome('')
      setDescricao('')
      setGrupoId('')
      setImpeditivo(
        false
      )
      setTempo('')
      setOrdem('0')

      router.refresh()
    } catch (error) {
      setErro(
        error instanceof
          Error
          ? error.message
          : 'Erro ao salvar cadastro.'
      )
    } finally {
      setSalvando(
        false
      )
    }
  }


  async function alterarAtivo(
    registro:
      RegistroCatalogo
  ) {
    if (!podeEditar) {
      return
    }

    setErro(null)
    setSucesso(null)

    try {
      await alterarStatusCatalogoManutencao(
        tipoAtual(),
        registro.id,
        !registro.ativo
      )

      router.refresh()
    } catch (error) {
      setErro(
        error instanceof
          Error
          ? error.message
          : 'Erro ao alterar cadastro.'
      )
    }
  }


  const podeAbrirNovo =
    podeCriar

  const formularioDisponivel =
    editandoId
      ? podeEditar
      : podeCriar


  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {ABAS.map(
            (item) => {
              const ativo =
                aba ===
                item.id

              let quantidade =
                0

              switch (
                item.id
              ) {
                case 'grupos':
                  quantidade =
                    catalogo
                      .grupos
                      .length
                  break

                case 'defeitos':
                  quantidade =
                    catalogo
                      .defeitos
                      .length
                  break

                case 'servicos':
                  quantidade =
                    catalogo
                      .servicos
                      .length
                  break

                case 'causas':
                  quantidade =
                    catalogo
                      .causas
                      .length
                  break

                case 'areas':
                  quantidade =
                    catalogo
                      .areas
                      .length
                  break

                case 'origens':
                  quantidade =
                    catalogo
                      .origens
                      .length
                  break
              }

              return (
                <button
                  key={
                    item.id
                  }
                  type="button"
                  onClick={() =>
                    trocarAba(
                      item.id
                    )
                  }
                  className={
                    ativo
                      ? 'rounded-lg bg-[#1b4eb4] px-3 py-2 text-sm font-semibold text-white'
                      : 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50'
                  }
                >
                  {
                    item.label
                  }

                  <span
                    className={
                      ativo
                        ? 'ml-2 text-xs text-blue-100'
                        : 'ml-2 text-xs text-slate-400'
                    }
                  >
                    {
                      quantidade
                    }
                  </span>
                </button>
              )
            }
          )}
        </div>
      </div>

      {erro && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />

          <p className="text-sm font-medium text-red-800">
            {erro}
          </p>
        </div>
      )}

      {sucesso && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />

          <p className="text-sm font-medium text-emerald-800">
            {sucesso}
          </p>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">
                  {
                    ABAS.find(
                      (item) =>
                        item.id ===
                        aba
                    )?.label
                  }
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {
                    ABAS.find(
                      (item) =>
                        item.id ===
                        aba
                    )
                      ?.descricao
                  }
                </p>
              </div>

              {podeAbrirNovo && (
                <button
                  type="button"
                  onClick={
                    limparFormulario
                  }
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1b4eb4] px-3 text-sm font-semibold text-white transition hover:bg-[#163f91]"
                >
                  <Plus className="h-4 w-4" />

                  Novo
                </button>
              )}
            </div>

            <div className="relative mt-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

              <input
                value={
                  busca
                }
                onChange={(
                  event
                ) =>
                  setBusca(
                    event
                      .target
                      .value
                  )
                }
                placeholder="Buscar cadastro..."
                className="h-10 w-full rounded-lg border border-slate-200 pl-10 pr-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {registrosFiltrados.length ===
          0 ? (
            <div className="px-6 py-16 text-center">
              <Wrench className="mx-auto h-9 w-9 text-slate-300" />

              <p className="mt-3 text-sm font-semibold text-slate-700">
                Nenhum cadastro encontrado
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {registrosFiltrados.map(
                (
                  registro
                ) => {
                  const detalhe =
                    detalheRegistro(
                      registro
                    )

                  return (
                    <div
                      key={
                        registro.id
                      }
                      className={
                        registro.ativo
                          ? 'flex items-center gap-4 px-5 py-4 transition hover:bg-slate-50'
                          : 'flex items-center gap-4 bg-slate-50/70 px-5 py-4 opacity-65'
                      }
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {
                              registro.nome
                            }
                          </p>

                          {!registro.ativo && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              Inativo
                            </span>
                          )}

                          {'impeditivo' in
                            registro &&
                            registro.impeditivo && (
                              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                Impeditivo
                              </span>
                            )}
                        </div>

                        {detalhe && (
                          <p className="mt-1 text-xs font-medium text-blue-700">
                            {
                              detalhe
                            }
                          </p>
                        )}

                        {registro.descricao && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                            {
                              registro.descricao
                            }
                          </p>
                        )}
                      </div>

                      {podeEditar && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              editar(
                                registro
                              )
                            }
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-blue-700"
                            title="Editar"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              alterarAtivo(
                                registro
                              )
                            }
                            className={
                              registro.ativo
                                ? 'rounded-lg px-2 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50'
                                : 'rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50'
                            }
                          >
                            {registro.ativo
                              ? 'Desativar'
                              : 'Ativar'}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                }
              )}
            </div>
          )}
        </div>

        <div className="self-start rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:sticky xl:top-5">
          {formularioDisponivel ? (
            <form
              onSubmit={
                handleSalvar
              }
              className="space-y-4"
            >
              <div className="border-b border-slate-100 pb-4">
                <h3 className="font-semibold text-slate-900">
                  {editandoId
                    ? 'Editar cadastro'
                    : 'Novo cadastro'}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  {
                    ABAS.find(
                      (item) =>
                        item.id ===
                        aba
                    )
                      ?.descricao
                  }
                </p>
              </div>

              {[
                'defeitos',
                'servicos',
                'causas',
              ].includes(
                aba
              ) && (
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-slate-700">
                    Sistema / Grupo
                    {aba !==
                      'causas' &&
                      ' *'}
                  </span>

                  <select
                    required={
                      aba !==
                      'causas'
                    }
                    value={
                      grupoId
                    }
                    onChange={(
                      event
                    ) =>
                      setGrupoId(
                        event
                          .target
                          .value
                      )
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="">
                      {aba ===
                      'causas'
                        ? 'Geral / todos'
                        : 'Selecione'}
                    </option>

                    {gruposAtivos.map(
                      (
                        grupo
                      ) => (
                        <option
                          key={
                            grupo.id
                          }
                          value={
                            grupo.id
                          }
                        >
                          {
                            grupo.nome
                          }
                        </option>
                      )
                    )}
                  </select>
                </label>
              )}

              <label className="block space-y-2">
                <span className="text-sm font-medium text-slate-700">
                  Nome *
                </span>

                <input
                  required
                  value={
                    nome
                  }
                  onChange={(
                    event
                  ) =>
                    setNome(
                      event
                        .target
                        .value
                    )
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-slate-700">
                  Descrição
                </span>

                <textarea
                  value={
                    descricao
                  }
                  onChange={(
                    event
                  ) =>
                    setDescricao(
                      event
                        .target
                        .value
                    )
                  }
                  rows={4}
                  className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </label>

              {aba ===
                'grupos' && (
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-slate-700">
                    Ordem de exibição
                  </span>

                  <input
                    type="number"
                    min="0"
                    value={
                      ordem
                    }
                    onChange={(
                      event
                    ) =>
                      setOrdem(
                        event
                          .target
                          .value
                      )
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                </label>
              )}

              {aba ===
                'servicos' && (
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-slate-700">
                    Tempo padrão em minutos
                  </span>

                  <input
                    type="number"
                    min="0"
                    value={
                      tempo
                    }
                    onChange={(
                      event
                    ) =>
                      setTempo(
                        event
                          .target
                          .value
                      )
                    }
                    placeholder="Opcional"
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                </label>
              )}

              {aba ===
                'defeitos' && (
                <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <input
                    type="checkbox"
                    checked={
                      impeditivo
                    }
                    onChange={(
                      event
                    ) =>
                      setImpeditivo(
                        event
                          .target
                          .checked
                      )
                    }
                    className="mt-0.5 h-4 w-4"
                  />

                  <div>
                    <p className="text-sm font-medium text-slate-700">
                      Defeito impeditivo
                    </p>

                    <p className="mt-0.5 text-xs text-slate-500">
                      Indica uma falha que pode impedir a operação do veículo.
                    </p>
                  </div>
                </label>
              )}

              {aba ===
                'origens' &&
                editandoId && (
                  <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
                    <p className="text-xs text-blue-800">
                      O código técnico da origem é preservado para não quebrar históricos e automações.
                    </p>
                  </div>
                )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                {editandoId && (
                  <button
                    type="button"
                    onClick={
                      limparFormulario
                    }
                    className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                )}

                <button
                  type="submit"
                  disabled={
                    salvando
                  }
                  className="h-9 min-w-[100px] rounded-lg bg-[#1b4eb4] px-4 text-sm font-semibold text-white transition hover:bg-[#163f91] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {salvando
                    ? 'Salvando...'
                    : editandoId
                      ? 'Salvar'
                      : 'Cadastrar'}
                </button>
              </div>
            </form>
          ) : (
            <div className="py-8 text-center">
              <Wrench className="mx-auto h-8 w-8 text-slate-300" />

              <p className="mt-3 text-sm font-semibold text-slate-700">
                Consulta do catálogo
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Seu acesso permite visualizar os cadastros, mas não alterá-los.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}