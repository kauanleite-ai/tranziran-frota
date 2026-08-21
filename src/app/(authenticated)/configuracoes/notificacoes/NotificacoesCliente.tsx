'use client'

import {
  useMemo,
  useState,
} from 'react'

import Link from 'next/link'

import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  CircleOff,
  Clock3,
  Mail,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from 'lucide-react'

import {
  useRouter,
} from 'next/navigation'

import {
  Button,
} from '@/components/ui/Button'

import {
  Card,
  CardHeader,
} from '@/components/ui/Card'

import {
  Input,
} from '@/components/ui/Input'

import {
  Modal,
} from '@/components/ui/Modal'

import {
  Select,
} from '@/components/ui/Select'

import {
  useToast,
} from '@/components/ui/Toast'

import {
  alterarStatusDestinatarioNotificacao,
  excluirDestinatarioNotificacao,
  salvarDestinatarioNotificacao,
} from '@/lib/actions/notificacoes'

import type {
  DadosNotificacoesAdmin,
  DestinatarioNotificacao,
  EventoNotificacao,
  SalvarDestinatarioNotificacaoInput,
  StatusEnvioNotificacao,
  TipoDestinatarioNotificacao,
} from '@/types/notificacoes'


type Props = {
  dados:
    DadosNotificacoesAdmin
}


type FormDestinatario = {
  id?: string
  modulo_id: string
  empresa_id: string
  unidade_id: string
  evento: EventoNotificacao
  nome: string
  email: string
  tipo: TipoDestinatarioNotificacao
  ativo: boolean
}


const EVENTOS:
  Array<{
    value: EventoNotificacao
    label: string
  }> = [
    {
      value:
        'os_criada',
      label:
        'OS criada',
    },
    {
      value:
        'os_critica',
      label:
        'OS crítica / impeditiva',
    },
    {
      value:
        'os_atribuida',
      label:
        'OS atribuída',
    },
    {
      value:
        'os_aguardando_peca',
      label:
        'Aguardando peça',
    },
    {
      value:
        'os_enviada_terceiro',
      label:
        'Enviada para terceiro',
    },
    {
      value:
        'devolutiva_recebida',
      label:
        'Devolutiva recebida',
    },
    {
      value:
        'os_aguardando_validacao',
      label:
        'Aguardando validação',
    },
    {
      value:
        'os_concluida',
      label:
        'OS concluída',
    },
  ]


const EVENTO_LABEL =
  Object.fromEntries(
    EVENTOS.map(
      (evento) => [
        evento.value,
        evento.label,
      ]
    )
  ) as Record<
    EventoNotificacao,
    string
  >


function novoForm():
FormDestinatario {

  return {
    modulo_id:
      '',

    empresa_id:
      '',

    unidade_id:
      '',

    evento:
      'os_criada',

    nome:
      '',

    email:
      '',

    tipo:
      'to',

    ativo:
      true,
  }
}


function dataHora(
  valor: string | null
) {

  if (!valor) {
    return '—'
  }


  return new Intl
    .DateTimeFormat(
      'pt-BR',
      {
        dateStyle:
          'short',

        timeStyle:
          'short',
      }
    )
    .format(
      new Date(valor)
    )
}


function statusEnvioClasse(
  status:
    StatusEnvioNotificacao
) {

  const classes:
    Record<
      StatusEnvioNotificacao,
      string
    > = {
      enviado:
        'bg-emerald-50 text-emerald-700 border-emerald-200',

      erro:
        'bg-red-50 text-red-700 border-red-200',

      pendente:
        'bg-amber-50 text-amber-700 border-amber-200',

      sem_destinatario:
        'bg-orange-50 text-orange-700 border-orange-200',

      ignorado_regra:
        'bg-slate-100 text-slate-600 border-slate-200',
    }


  return classes[status]
}


function statusEnvioLabel(
  status:
    StatusEnvioNotificacao
) {

  const labels:
    Record<
      StatusEnvioNotificacao,
      string
    > = {
      enviado:
        'Enviado',

      erro:
        'Erro',

      pendente:
        'Pendente',

      sem_destinatario:
        'Sem destinatário',

      ignorado_regra:
        'Ignorado pela regra',
    }


  return labels[status]
}


export function
NotificacoesCliente({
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
    modalAberto,
    setModalAberto,
  ] =
    useState(false)


  const [
    salvando,
    setSalvando,
  ] =
    useState(false)


  const [
    processandoId,
    setProcessandoId,
  ] =
    useState<
      string | null
    >(null)


  const [
    form,
    setForm,
  ] =
    useState<
      FormDestinatario
    >(
      novoForm()
    )


  const moduloMap =
    useMemo(
      () =>
        new Map(
          dados.modulos.map(
            (modulo) => [
              modulo.id,
              modulo,
            ]
          )
        ),
      [
        dados.modulos,
      ]
    )


  const empresaMap =
    useMemo(
      () =>
        new Map(
          dados.empresas.map(
            (empresa) => [
              empresa.id,
              empresa,
            ]
          )
        ),
      [
        dados.empresas,
      ]
    )


  const unidadeMap =
    useMemo(
      () =>
        new Map(
          dados.unidades.map(
            (unidade) => [
              unidade.id,
              unidade,
            ]
          )
        ),
      [
        dados.unidades,
      ]
    )


  const unidadesDisponiveis =
    useMemo(
      () => {

        if (
          !form.empresa_id
        ) {
          return []
        }


        return dados.unidades
          .filter(
            (unidade) =>
              unidade.empresa_id ===
              form.empresa_id
          )
      },
      [
        dados.unidades,
        form.empresa_id,
      ]
    )


  const totalAtivos =
    dados.destinatarios
      .filter(
        (destinatario) =>
          destinatario.ativo
      )
      .length


  const totalEnviados =
    dados.envios
      .filter(
        (envio) =>
          envio.status ===
          'enviado'
      )
      .length


  const totalFalhas =
    dados.envios
      .filter(
        (envio) =>
          envio.status ===
            'erro' ||
          envio.status ===
            'sem_destinatario'
      )
      .length


  function abrirNovo() {

    setForm(
      novoForm()
    )

    setModalAberto(
      true
    )
  }


  function abrirEditar(
    destinatario:
      DestinatarioNotificacao
  ) {

    setForm({
      id:
        destinatario.id,

      modulo_id:
        destinatario.modulo_id,

      empresa_id:
        destinatario.empresa_id ??
        '',

      unidade_id:
        destinatario.unidade_id ??
        '',

      evento:
        destinatario.evento,

      nome:
        destinatario.nome ??
        '',

      email:
        destinatario.email,

      tipo:
        destinatario.tipo,

      ativo:
        destinatario.ativo,
    })


    setModalAberto(
      true
    )
  }


  async function salvar() {

    if (
      !form.modulo_id
    ) {
      return toastError(
        'Selecione o módulo.'
      )
    }


    if (
      !form.email.trim()
    ) {
      return toastError(
        'Informe o e-mail.'
      )
    }


    setSalvando(
      true
    )


    try {

      const input:
        SalvarDestinatarioNotificacaoInput = {
          id:
            form.id,

          modulo_id:
            form.modulo_id,

          empresa_id:
            form.empresa_id ||
            null,

          unidade_id:
            form.unidade_id ||
            null,

          evento:
            form.evento,

          nome:
            form.nome ||
            null,

          email:
            form.email,

          tipo:
            form.tipo,

          ativo:
            form.ativo,
        }


      await salvarDestinatarioNotificacao(
        input
      )


      success(
        form.id
          ? 'Destinatário atualizado.'
          : 'Destinatário cadastrado.'
      )


      setModalAberto(
        false
      )


      router.refresh()

    } catch (erro) {

      toastError(
        erro instanceof Error
          ? erro.message
          : 'Erro ao salvar destinatário.'
      )

    } finally {

      setSalvando(
        false
      )
    }
  }


  async function alternarStatus(
    destinatario:
      DestinatarioNotificacao
  ) {

    setProcessandoId(
      destinatario.id
    )


    try {

      await alterarStatusDestinatarioNotificacao(
        destinatario.id,
        !destinatario.ativo
      )


      success(
        destinatario.ativo
          ? 'Destinatário desativado.'
          : 'Destinatário ativado.'
      )


      router.refresh()

    } catch (erro) {

      toastError(
        erro instanceof Error
          ? erro.message
          : 'Erro ao alterar destinatário.'
      )

    } finally {

      setProcessandoId(
        null
      )
    }
  }


  async function excluir(
    destinatario:
      DestinatarioNotificacao
  ) {

    const confirmar =
      window.confirm(
        `Excluir ${destinatario.email} desta configuração?`
      )


    if (!confirmar) {
      return
    }


    setProcessandoId(
      destinatario.id
    )


    try {

      await excluirDestinatarioNotificacao(
        destinatario.id
      )


      success(
        'Destinatário excluído.'
      )


      router.refresh()

    } catch (erro) {

      toastError(
        erro instanceof Error
          ? erro.message
          : 'Erro ao excluir destinatário.'
      )

    } finally {

      setProcessandoId(
        null
      )
    }
  }


  function escopo(
    destinatario:
      DestinatarioNotificacao
  ) {

    if (
      destinatario.unidade_id
    ) {

      const unidade =
        unidadeMap.get(
          destinatario.unidade_id
        )


      const empresa =
        destinatario.empresa_id
          ? empresaMap.get(
              destinatario.empresa_id
            )
          : null


      return [
        empresa?.nome,
        unidade?.nome,
      ]
        .filter(Boolean)
        .join(' / ')
    }


    if (
      destinatario.empresa_id
    ) {
      return (
        empresaMap.get(
          destinatario.empresa_id
        )?.nome ??
        'Empresa'
      )
    }


    return 'Todas as operações'
  }


  return (
    <div className="flex-1 space-y-6 p-6">

      <div className="flex flex-wrap items-center justify-between gap-3">

        <Link
          href="/configuracoes"
          className="
            inline-flex items-center gap-2
            text-sm font-medium text-slate-500
            transition-colors hover:text-slate-900
          "
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para Configurações
        </Link>


        <Button
          size="sm"
          onClick={abrirNovo}
        >
          <Plus className="h-4 w-4" />
          Novo destinatário
        </Button>

      </div>


      <div className="
        grid grid-cols-1 gap-4
        md:grid-cols-3
      ">

        <div className="
          rounded-xl border border-slate-200
          bg-white p-4
        ">
          <div className="
            flex items-center gap-2
            text-xs font-semibold
            uppercase tracking-wide
            text-slate-500
          ">
            <Mail className="h-4 w-4" />
            Destinatários ativos
          </div>

          <div className="
            mt-2 text-2xl font-bold
            text-slate-900
          ">
            {totalAtivos}
          </div>
        </div>


        <div className="
          rounded-xl border border-slate-200
          bg-white p-4
        ">
          <div className="
            flex items-center gap-2
            text-xs font-semibold
            uppercase tracking-wide
            text-slate-500
          ">
            <CheckCircle2 className="h-4 w-4" />
            Envios recentes
          </div>

          <div className="
            mt-2 text-2xl font-bold
            text-emerald-700
          ">
            {totalEnviados}
          </div>
        </div>


        <div className="
          rounded-xl border border-slate-200
          bg-white p-4
        ">
          <div className="
            flex items-center gap-2
            text-xs font-semibold
            uppercase tracking-wide
            text-slate-500
          ">
            <TriangleAlert className="h-4 w-4" />
            Requer atenção
          </div>

          <div className={`
            mt-2 text-2xl font-bold
            ${
              totalFalhas > 0
                ? 'text-red-700'
                : 'text-slate-900'
            }
          `}>
            {totalFalhas}
          </div>
        </div>

      </div>


      <Card>
        <CardHeader
          title="Destinatários"
          description="Defina quem recebe cada evento por módulo e operação."
          action={
            <Button
              size="sm"
              onClick={abrirNovo}
            >
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
          }
        />


        {dados.destinatarios.length === 0 ? (

          <div className="
            flex flex-col items-center
            justify-center px-6 py-12
            text-center
          ">
            <BellRing className="
              mb-3 h-9 w-9
              text-slate-300
            " />

            <p className="
              text-sm font-semibold
              text-slate-700
            ">
              Nenhum destinatário configurado
            </p>

            <p className="
              mt-1 max-w-lg text-xs
              text-slate-500
            ">
              Enquanto não houver configuração,
              Manutenção de Cavalos continuará usando
              o fallback MANUTENCAO_EMAILS.
            </p>
          </div>

        ) : (

          <div className="overflow-x-auto">

            <table className="w-full text-sm">

              <thead>
                <tr className="
                  border-b border-slate-200
                  bg-slate-50 text-left
                  text-[11px] font-semibold
                  uppercase tracking-wide
                  text-slate-500
                ">
                  <th className="px-4 py-3">
                    Destino
                  </th>

                  <th className="px-4 py-3">
                    Evento
                  </th>

                  <th className="px-4 py-3">
                    Operação
                  </th>

                  <th className="px-4 py-3">
                    E-mail
                  </th>

                  <th className="px-4 py-3">
                    Tipo
                  </th>

                  <th className="px-4 py-3">
                    Status
                  </th>

                  <th className="
                    px-4 py-3 text-right
                  ">
                    Ações
                  </th>
                </tr>
              </thead>


              <tbody>

                {dados.destinatarios.map(
                  (destinatario) => {

                    const modulo =
                      moduloMap.get(
                        destinatario.modulo_id
                      )


                    return (
                      <tr
                        key={destinatario.id}
                        className="
                          border-b border-slate-100
                          last:border-0
                          hover:bg-slate-50/70
                        "
                      >
                        <td className="px-4 py-3">
                          <div className="
                            font-medium text-slate-900
                          ">
                            {modulo?.nome ?? 'Módulo'}
                          </div>
                        </td>


                        <td className="px-4 py-3">
                          <span className="text-slate-700">
                            {EVENTO_LABEL[
                              destinatario.evento
                            ]}
                          </span>
                        </td>


                        <td className="px-4 py-3">
                          <span className="
                            text-xs text-slate-600
                          ">
                            {escopo(
                              destinatario
                            )}
                          </span>
                        </td>


                        <td className="px-4 py-3">
                          <div className="
                            font-medium text-slate-800
                          ">
                            {destinatario.email}
                          </div>

                          {destinatario.nome && (
                            <div className="
                              mt-0.5 text-xs
                              text-slate-500
                            ">
                              {destinatario.nome}
                            </div>
                          )}
                        </td>


                        <td className="px-4 py-3">
                          <span className="
                            rounded-md bg-slate-100
                            px-2 py-1 text-[11px]
                            font-semibold text-slate-600
                          ">
                            {
                              destinatario.tipo ===
                              'to'
                                ? 'PARA'
                                : 'CC'
                            }
                          </span>
                        </td>


                        <td className="px-4 py-3">
                          <span className={`
                            inline-flex items-center
                            gap-1 rounded-full border
                            px-2 py-1 text-[11px]
                            font-semibold
                            ${
                              destinatario.ativo
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-slate-100 text-slate-500'
                            }
                          `}>
                            {
                              destinatario.ativo
                                ? 'Ativo'
                                : 'Inativo'
                            }
                          </span>
                        </td>


                        <td className="
                          px-4 py-3
                          text-right
                        ">
                          <div className="
                            flex items-center
                            justify-end gap-1
                          ">

                            <button
                              type="button"
                              onClick={() =>
                                abrirEditar(
                                  destinatario
                                )
                              }
                              disabled={
                                processandoId ===
                                destinatario.id
                              }
                              title="Editar"
                              className="
                                rounded-lg p-2
                                text-slate-400
                                transition-colors
                                hover:bg-slate-100
                                hover:text-slate-700
                                disabled:opacity-40
                              "
                            >
                              <Pencil className="h-4 w-4" />
                            </button>


                            <button
                              type="button"
                              onClick={() =>
                                alternarStatus(
                                  destinatario
                                )
                              }
                              disabled={
                                processandoId ===
                                destinatario.id
                              }
                              title={
                                destinatario.ativo
                                  ? 'Desativar'
                                  : 'Ativar'
                              }
                              className="
                                rounded-lg p-2
                                text-slate-400
                                transition-colors
                                hover:bg-slate-100
                                hover:text-slate-700
                                disabled:opacity-40
                              "
                            >
                              <CircleOff className="h-4 w-4" />
                            </button>


                            <button
                              type="button"
                              onClick={() =>
                                excluir(
                                  destinatario
                                )
                              }
                              disabled={
                                processandoId ===
                                destinatario.id
                              }
                              title="Excluir"
                              className="
                                rounded-lg p-2
                                text-slate-400
                                transition-colors
                                hover:bg-red-50
                                hover:text-red-600
                                disabled:opacity-40
                              "
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>

                          </div>
                        </td>
                      </tr>
                    )
                  }
                )}

              </tbody>
            </table>

          </div>
        )}
      </Card>


      <Card>
        <CardHeader
          title="Histórico de envios"
          description="Últimas 60 notificações processadas pelo sistema."
        />


        {dados.envios.length === 0 ? (

          <div className="
            flex flex-col items-center
            justify-center px-6 py-10
            text-center
          ">
            <Clock3 className="
              mb-3 h-8 w-8
              text-slate-300
            " />

            <p className="
              text-sm text-slate-500
            ">
              Nenhuma notificação processada ainda.
            </p>
          </div>

        ) : (

          <div className="overflow-x-auto">

            <table className="w-full text-sm">

              <thead>
                <tr className="
                  border-b border-slate-200
                  bg-slate-50 text-left
                  text-[11px] font-semibold
                  uppercase tracking-wide
                  text-slate-500
                ">
                  <th className="px-4 py-3">
                    Data
                  </th>

                  <th className="px-4 py-3">
                    OS / Veículo
                  </th>

                  <th className="px-4 py-3">
                    Destino
                  </th>

                  <th className="px-4 py-3">
                    Destinatários
                  </th>

                  <th className="px-4 py-3">
                    Status
                  </th>

                  <th className="px-4 py-3">
                    Tent.
                  </th>
                </tr>
              </thead>


              <tbody>

                {dados.envios.map(
                  (envio) => (
                    <tr
                      key={envio.id}
                      className="
                        border-b border-slate-100
                        align-top last:border-0
                      "
                    >
                      <td className="
                        whitespace-nowrap
                        px-4 py-3 text-xs
                        text-slate-500
                      ">
                        {dataHora(
                          envio.enviado_em ??
                          envio.criado_em
                        )}
                      </td>


                      <td className="px-4 py-3">
                        <div className="
                          font-semibold
                          text-slate-900
                        ">
                          {
                            envio.ordem_numero
                              ? `OS #${envio.ordem_numero}`
                              : 'OS'
                          }
                        </div>

                        <div className="
                          text-xs text-slate-500
                        ">
                          {envio.placa ?? '—'}
                        </div>
                      </td>


                      <td className="px-4 py-3">
                        <div className="
                          text-sm text-slate-700
                        ">
                          {envio.modulo_nome}
                        </div>
                      </td>


                      <td className="px-4 py-3">
                        {
                          envio.destinatarios.length >
                          0
                            ? (
                              <div className="
                                max-w-[320px]
                                break-words text-xs
                                text-slate-600
                              ">
                                {envio.destinatarios.join(
                                  ', '
                                )}
                              </div>
                            )
                            : (
                              <span className="
                                text-xs text-slate-400
                              ">
                                Nenhum
                              </span>
                            )
                        }

                        {envio.erro && (
                          <div className="
                            mt-1 max-w-[380px]
                            text-xs text-red-600
                          ">
                            {envio.erro}
                          </div>
                        )}
                      </td>


                      <td className="px-4 py-3">
                        <span className={`
                          inline-flex rounded-full
                          border px-2 py-1
                          text-[11px] font-semibold
                          ${statusEnvioClasse(
                            envio.status
                          )}
                        `}>
                          {statusEnvioLabel(
                            envio.status
                          )}
                        </span>
                      </td>


                      <td className="
                        px-4 py-3 text-center
                        text-xs text-slate-500
                      ">
                        {envio.tentativas}
                      </td>
                    </tr>
                  )
                )}

              </tbody>
            </table>

          </div>
        )}
      </Card>


      <Modal
        open={modalAberto}
        onClose={() =>
          setModalAberto(
            false
          )
        }
        title={
          form.id
            ? 'Editar destinatário'
            : 'Novo destinatário'
        }
        size="md"
      >

        <div className="space-y-4">

          <Select
            label="Módulo / destino"
            value={form.modulo_id}
            onChange={(evento) =>
              setForm(
                (atual) => ({
                  ...atual,
                  modulo_id:
                    evento.target.value,
                })
              )
            }
            options={
              dados.modulos.map(
                (modulo) => ({
                  value:
                    modulo.id,

                  label:
                    modulo.nome,
                })
              )
            }
            placeholder="Selecione o módulo"
            required
          />


          <Select
            label="Evento"
            value={form.evento}
            onChange={(evento) =>
              setForm(
                (atual) => ({
                  ...atual,
                  evento:
                    evento.target.value as
                      EventoNotificacao,
                })
              )
            }
            options={EVENTOS}
            required
          />


          <div className="
            grid grid-cols-1 gap-3
            md:grid-cols-2
          ">

            <Select
              label="Empresa"
              value={form.empresa_id}
              onChange={(evento) =>
                setForm(
                  (atual) => ({
                    ...atual,
                    empresa_id:
                      evento.target.value,

                    unidade_id:
                      '',
                  })
                )
              }
              options={[
                {
                  value: '',
                  label:
                    'Todas as empresas',
                },
                ...dados.empresas.map(
                  (empresa) => ({
                    value:
                      empresa.id,

                    label:
                      empresa.nome,
                  })
                ),
              ]}
            />


            <Select
              label="Unidade / Base"
              value={form.unidade_id}
              onChange={(evento) =>
                setForm(
                  (atual) => ({
                    ...atual,
                    unidade_id:
                      evento.target.value,
                  })
                )
              }
              options={[
                {
                  value: '',
                  label:
                    'Todas as unidades',
                },
                ...unidadesDisponiveis.map(
                  (unidade) => ({
                    value:
                      unidade.id,

                    label:
                      [
                        unidade.nome,
                        unidade.cidade,
                        unidade.estado,
                      ]
                        .filter(Boolean)
                        .join(' - '),
                  })
                ),
              ]}
              disabled={
                !form.empresa_id
              }
            />

          </div>


          <div className="
            rounded-lg border
            border-blue-100
            bg-blue-50 px-3 py-2
            text-xs text-blue-800
          ">
            Sem empresa e unidade:
            vale para todas as operações.

            <br />

            Empresa sem unidade:
            vale para todas as bases daquela empresa.

            <br />

            Empresa + unidade:
            vale somente para aquela operação.
          </div>


          <div className="
            grid grid-cols-1 gap-3
            md:grid-cols-[1fr_140px]
          ">

            <Input
              label="Nome / identificação"
              value={form.nome}
              onChange={(evento) =>
                setForm(
                  (atual) => ({
                    ...atual,
                    nome:
                      evento.target.value,
                  })
                )
              }
              placeholder="Ex.: Supervisor da Borracharia"
            />


            <Select
              label="Envio"
              value={form.tipo}
              onChange={(evento) =>
                setForm(
                  (atual) => ({
                    ...atual,
                    tipo:
                      evento.target.value as
                        TipoDestinatarioNotificacao,
                  })
                )
              }
              options={[
                {
                  value:
                    'to',

                  label:
                    'Para',
                },
                {
                  value:
                    'cc',

                  label:
                    'Cc',
                },
              ]}
            />

          </div>


          <Input
            label="E-mail"
            type="email"
            value={form.email}
            onChange={(evento) =>
              setForm(
                (atual) => ({
                  ...atual,
                  email:
                    evento.target.value,
                })
              )
            }
            placeholder="responsavel@tranziran.com"
            required
          />


          <label className="
            flex cursor-pointer
            items-center gap-2
          ">
            <input
              type="checkbox"
              checked={form.ativo}
              onChange={(evento) =>
                setForm(
                  (atual) => ({
                    ...atual,
                    ativo:
                      evento.target.checked,
                  })
                )
              }
              className="
                h-4 w-4 rounded
                border-slate-300
                text-blue-600
              "
            />

            <span className="
              text-sm text-slate-700
            ">
              Destinatário ativo
            </span>
          </label>


          <div className="
            flex justify-end gap-3
            border-t border-slate-100
            pt-3
          ">
            <Button
              variant="outline"
              onClick={() =>
                setModalAberto(
                  false
                )
              }
            >
              Cancelar
            </Button>

            <Button
              onClick={salvar}
              loading={salvando}
            >
              Salvar
            </Button>
          </div>

        </div>

      </Modal>

    </div>
  )
}