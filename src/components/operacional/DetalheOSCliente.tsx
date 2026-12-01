'use client'

import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

import {
  useRouter,
} from 'next/navigation'

import {
  useState,
  useTransition,
} from 'react'

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  ShieldAlert,
  Truck,
  Wrench,
} from 'lucide-react'

import {
  Button,
} from '@/components/system/ui/Button'

import {
  StatusDot,
  type StatusTone,
} from '@/components/system/ui/StatusDot'

import {
  registrarAcompanhamentoFrotaOS,
  registrarTratativaOS,
} from '@/lib/actions/os-operacional'

import type {
  OSDetalhe,
  StatusOSDetalhe,
} from '@/types/os-operacional'


const STATUS_LABEL:
Record<
  StatusOSDetalhe,
  string
> = {

  aberta:
    'Aberta',

  triagem:
    'Em análise',

  em_execucao:
    'Em tratamento',

  aguardando_peca:
    'Aguardando peça',

  aguardando_terceiro:
    'Aguardando terceiro',

  aguardando_validacao:
    'Aguardando validação',
  resolvida: 'Resolvida',

  concluida:
    'Concluída',

  cancelada:
    'Cancelada',
}


const STATUS_TRATATIVA:
Array<{
  value:
    StatusOSDetalhe

  label:
    string
}> = [

  {
    value:
      'aberta',

    label:
      'Aberta',
  },

  {
    value: 'resolvida',
    label: 'Resolvida',
  },
  {
    value:
      'triagem',

    label:
      'Em análise',
  },

  {
    value:
      'em_execucao',

    label:
      'Em tratamento',
  },

  {
    value:
      'aguardando_peca',

    label:
      'Aguardando peça',
  },

  {
    value:
      'aguardando_terceiro',

    label:
      'Aguardando terceiro',
  },

  {
    value:
      'aguardando_validacao',

    label:
      'Aguardando validação',
  },

  {
    value:
      'concluida',

    label:
      'Concluída',
  },
]


function formatarDataHora(
  valor:
    string |
    null
) {

  if (!valor) {
    return '—'
  }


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
    new Date(
      valor
    )
  )
}


function formatarStatus(
  valor:
    string |
    null
) {

  if (!valor) {
    return 'Início'
  }


  if (
    valor in
    STATUS_LABEL
  ) {

    return STATUS_LABEL[
      valor as
        StatusOSDetalhe
    ]
  }


  return valor
    .replaceAll(
      '_',
      ' '
    )
}


function prioridadeLabel(
  prioridade: string
) {

  const labels:
  Record<
    string,
    string
  > = {

    baixa:
      'Baixa',

    media:
      'Média',

    alta:
      'Alta',

    critica:
      'Crítica',
  }


  return (
    labels[
      prioridade
    ] ??
    prioridade
  )
}


function statusTone(
  status:
    StatusOSDetalhe
):
StatusTone {

  if (
    status ===
    'concluida'
  ) {

    return 'ok'
  }


  if (
    status ===
    'cancelada'
  ) {

    return 'idle'
  }


  if (
    status ===
    'em_execucao'
  ) {

    return 'info'
  }


  return 'warn'
}


function prioridadeTone(
  prioridade: string
):
StatusTone {

  if (
    prioridade ===
    'critica'
  ) {

    return 'danger'
  }


  if (
    prioridade ===
    'alta'
  ) {

    return 'warn'
  }


  return 'idle'
}


function SummaryCell({
  label,
  value,
  description,
  icon,
  tone,
}: {
  label: string
  value: React.ReactNode
  description?: React.ReactNode
  icon: React.ReactNode
  tone?: StatusTone
}) {

  return (
    <div
      className="
        min-h-[94px]
        border-r border-line
        px-4 py-3.5
        last:border-r-0
      "
    >

      <div
        className="
          flex items-center
          gap-2
          text-ink-muted
        "
      >
        {icon}

        <span
          className="
            text-[10px]
            font-semibold
            uppercase
            tracking-[0.08em]
          "
        >
          {label}
        </span>
      </div>


      <div
        className="
          mt-2
          min-w-0
        "
      >

        {
          tone
            ? (
                <StatusDot
                  tone={
                    tone
                  }
                  className="
                    text-sm
                    font-semibold
                  "
                >
                  {value}
                </StatusDot>
              )
            : (
                <div
                  className="
                    truncate
                    text-base
                    font-semibold
                    text-ink
                  "
                >
                  {value}
                </div>
              )
        }


        {
          description &&
          (
            <div
              className="
                mt-1
                text-[11px]
                text-ink-muted
              "
            >
              {description}
            </div>
          )
        }

      </div>

    </div>
  )
}


export function DetalheOSCliente({
  dados,
}: {
  dados:
    OSDetalhe
}) {

  const router =
    useRouter()


  const [
    pendente,
    iniciar,
  ] =
    useTransition()


  const [
    status,
    setStatus,
  ] =
    useState<
      StatusOSDetalhe
    >(
      dados.ordem.status === 'resolvida' ? 'concluida' : dados.ordem.status
    )


  const [
    tratativa,
    setTratativa,
  ] =
    useState('')

  const [evidencia, setEvidencia] = useState<File | null>(null)

  const [
    solucao,
    setSolucao,
  ] =
    useState('')


  const [
    acompanhamento,
    setAcompanhamento,
  ] =
    useState('')


  const [
    mensagem,
    setMensagem,
  ] =
    useState<
      string |
      null
    >(
      null
    )


  const [
    erro,
    setErro,
  ] =
    useState<
      string |
      null
    >(
      null
    )


  const encerrada =
    dados.ordem.status ===
      'concluida' ||
    dados.ordem.status ===
      'cancelada'
  const opcoesStatus = STATUS_TRATATIVA.filter(opcao => {
    if (dados.ordem.status === 'resolvida') return opcao.value === 'concluida'
    if (opcao.value === 'concluida') return false
    return opcao.value !== 'resolvida' || dados.ordem.status === 'em_execucao'
  })
  const statusSelecionado = opcoesStatus.some(opcao => opcao.value === status)
    ? status : (opcoesStatus[0]?.value ?? status)


  const moduloFrota =
    dados.modulo.codigo ===
      'frota'


  function salvarAcompanhamento() {

    setErro(
      null
    )

    setMensagem(
      null
    )


    iniciar(
      async () => {

        try {

          await registrarAcompanhamentoFrotaOS({
            ordemId:
              dados.ordem.id,

            observacao:
              acompanhamento,
          })


          setAcompanhamento(
            ''
          )


          setMensagem(
            'Acompanhamento registrado com sucesso.'
          )


          router.refresh()
        }
        catch (
          error
        ) {

          setErro(
            error instanceof
              Error
              ? error.message
              : 'Não foi possível registrar o acompanhamento.'
          )
        }
      }
    )
  }


  function salvar() {

    setErro(
      null
    )

    setMensagem(
      null
    )


    iniciar(
      async () => {

        let evidenciaPath: string | undefined
        const supabase = createClient()
        try {

          if (statusSelecionado === 'resolvida') {
            if (!evidencia) throw new Error('Anexe a evidência da resolução.')
            const extensoes: Record<string, string> = {
              'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
            }
            const extensao = extensoes[evidencia.type]
            if (!extensao || evidencia.size > 10 * 1024 * 1024) {
              throw new Error('Use JPEG, PNG, WebP ou PDF de até 10 MB.')
            }
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) throw new Error('Entre novamente para enviar a evidência.')
            const caminho = `${user.id}/${dados.ordem.id}/${crypto.randomUUID()}.${extensao}`
            const upload = await supabase.storage.from('os-evidencias').upload(caminho, evidencia, {
              contentType: evidencia.type, upsert: false,
            })
            if (upload.error) throw new Error('Não foi possível enviar a evidência.')
            evidenciaPath = caminho
          }
          await registrarTratativaOS({
            ordemId:
              dados.ordem.id,

            status: statusSelecionado,

            tratativa,

            solucao,
            evidenciaPath,
          })
          setEvidencia(null)


          setTratativa(
            ''
          )

          setSolucao(
            ''
          )


          setMensagem(
            'Tratativa registrada com sucesso.'
          )


          router.refresh()
        }
        catch (
          error
        ) {

          if (evidenciaPath) await supabase.storage.from('os-evidencias').remove([evidenciaPath])
          setErro(
            error instanceof
              Error
              ? error.message
              : 'Não foi possível registrar a tratativa.'
          )
        }
      }
    )
  }


  return (
    <div className="space-y-4">

      <section
        className="
          grid overflow-hidden
          rounded-[8px]
          border border-line
          bg-white
          sm:grid-cols-2
          xl:grid-cols-4
        "
      >

        <SummaryCell
          label="Veículo"
          icon={
            <Truck
              className="h-4 w-4"
              strokeWidth={1.7}
            />
          }
          value={
            dados.veiculo
              ?.placa ??
            '—'
          }
          description={
            dados.veiculo
              ?.codigo_frota
              ? `Frota ${dados.veiculo.codigo_frota}`
              : 'Sem número de frota'
          }
        />


        <SummaryCell
          label="Destino"
          icon={
            <ClipboardCheck
              className="h-4 w-4"
              strokeWidth={1.7}
            />
          }
          value={
            dados.modulo.nome
          }
          description={
            dados.ordem
              .origem_tipo ===
              'checklist'
              ? 'Origem: Checklist'
              : `Origem: ${dados.ordem.origem_tipo}`
          }
        />


        <SummaryCell
          label="Status"
          icon={
            <Clock
              className="h-4 w-4"
              strokeWidth={1.7}
            />
          }
          value={
            STATUS_LABEL[
              dados.ordem.status
            ]
          }
          tone={
            statusTone(
              dados.ordem.status
            )
          }
          description={
            `Atualizada ${formatarDataHora(dados.ordem.atualizado_em)}`
          }
        />


        <SummaryCell
          label="Prioridade"
          icon={
            <AlertTriangle
              className="h-4 w-4"
              strokeWidth={1.7}
            />
          }
          value={
            prioridadeLabel(
              dados.ordem
                .prioridade
            )
          }
          tone={
            prioridadeTone(
              dados.ordem
                .prioridade
            )
          }
          description={
            dados.ordem
              .bloqueia_veiculo
              ? 'Bloqueio operacional'
              : 'Sem bloqueio operacional'
          }
        />

      </section>


      {
        dados.ordem
          .bloqueia_veiculo &&
        (
          <div
            className="
              flex items-start
              gap-3
              rounded-[8px]
              border
              border-state-danger/20
              bg-state-danger-bg
              px-4 py-3
            "
          >

            <ShieldAlert
              className="
                mt-0.5
                h-4 w-4
                shrink-0
                text-state-danger
              "
            />


            <div>

              <p
                className="
                  text-sm
                  font-semibold
                  text-state-danger
                "
              >
                Esta OS possui impacto operacional no veículo
              </p>


              <p
                className="
                  mt-0.5
                  text-xs
                  text-state-danger/80
                "
              >
                A liberação deve respeitar a conclusão e validação da pendência.
              </p>

            </div>

          </div>
        )
      }


      <section
        className="
          overflow-hidden
          rounded-[8px]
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
            Problema identificado
          </h2>


          <p
            className="
              mt-0.5
              text-xs
              text-ink-muted
            "
          >
            {
              dados.ordem
                .titulo
            }
          </p>

        </div>


        <div className="p-4">

          {
            dados.ordem
              .descricao &&
            (
              <p
                className="
                  mb-4
                  text-sm
                  leading-relaxed
                  text-ink-secondary
                "
              >
                {
                  dados.ordem
                    .descricao
                }
              </p>
            )
          }


          {
            dados.itens.length ===
            0
              ? (
                  <div
                    className="
                      rounded-[7px]
                      bg-surface-subtle
                      px-3 py-3
                      text-xs
                      text-ink-muted
                    "
                  >
                    Nenhum item estruturado vinculado à OS.
                  </div>
                )
              : (
                  <div
                    className="
                      divide-y
                      divide-line-soft
                      rounded-[7px]
                      border border-line
                    "
                  >

                    {
                      dados.itens.map(
                        (
                          item,
                          index
                        ) => (

                          <div
                            key={
                              item.id
                            }
                            className="
                              px-4 py-3
                            "
                          >

                            <div
                              className="
                                flex items-start
                                gap-3
                              "
                            >

                              <span
                                className="
                                  tabular
                                  mt-0.5
                                  text-[10px]
                                  font-semibold
                                  text-ink-faint
                                "
                              >
                                {
                                  String(
                                    index +
                                    1
                                  )
                                    .padStart(
                                      2,
                                      '0'
                                    )
                                }
                              </span>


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
                                  {
                                    item.grupo
                                  }
                                </p>


                                {
                                  item.defeito &&
                                  (
                                    <p
                                      className="
                                        mt-0.5
                                        text-xs
                                        text-ink-secondary
                                      "
                                    >
                                      {
                                        item.defeito
                                      }
                                    </p>
                                  )
                                }


                                {
                                  item
                                    .observacao_abertura &&
                                  (
                                    <p
                                      className="
                                        mt-2
                                        rounded-[6px]
                                        bg-surface-subtle
                                        px-3 py-2
                                        text-xs
                                        leading-relaxed
                                        text-ink-muted
                                      "
                                    >
                                      {
                                        item
                                          .observacao_abertura
                                      }
                                    </p>
                                  )
                                }

                              </div>

                            </div>

                          </div>
                        )
                      )
                    }

                  </div>
                )
          }

        </div>

      </section>


      <div
        className="
          grid gap-4
          lg:grid-cols-2
          lg:items-start
        "
      >

        <section
          className="
            overflow-hidden
            rounded-[8px]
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
              Origem e veículo
            </h2>


            <p
              className="
                mt-0.5
                text-xs
                text-ink-muted
              "
            >
              Contexto que originou esta Ordem de Serviço
            </p>

          </div>


          <div className="divide-y divide-line-soft">

            <div
              className="
                flex items-center
                justify-between
                gap-4
                px-4 py-3
              "
            >

              <span
                className="
                  text-xs
                  text-ink-muted
                "
              >
                Abertura
              </span>


              <span
                className="
                  tabular
                  text-xs
                  font-medium
                  text-ink-secondary
                "
              >
                {
                  formatarDataHora(
                    dados.ordem
                      .criado_em
                  )
                }
              </span>

            </div>


            <div
              className="
                flex items-center
                justify-between
                gap-4
                px-4 py-3
              "
            >

              <span
                className="
                  text-xs
                  text-ink-muted
                "
              >
                KM de abertura
              </span>


              <span
                className="
                  tabular
                  text-xs
                  font-medium
                  text-ink-secondary
                "
              >
                {
                  dados.ordem
                    .km_abertura !==
                    null
                    ? `${dados.ordem.km_abertura.toLocaleString('pt-BR')} km`
                    : '—'
                }
              </span>

            </div>

          </div>


          <div
            className="
              space-y-2
              border-t border-line
              p-4
            "
          >

            {
              dados.veiculo &&
              (
                <Link
                  href={
                    `/veiculos/${dados.veiculo.id}`
                  }
                  className="
                    flex min-h-10
                    items-center
                    justify-between
                    gap-3
                    rounded-[7px]
                    border border-line
                    px-3
                    text-xs
                    font-semibold
                    text-navy-700
                    transition-colors
                    hover:bg-surface-subtle
                  "
                >

                  <span>
                    Abrir prontuário do veículo
                  </span>

                  <ExternalLink
                    className="h-3.5 w-3.5"
                  />

                </Link>
              )
            }


            {
              dados.ordem
                .checklist_id &&
              (
                <Link
                  href={
                    `/checklists/${dados.ordem.checklist_id}`
                  }
                  className="
                    flex min-h-10
                    items-center
                    justify-between
                    gap-3
                    rounded-[7px]
                    border border-line
                    px-3
                    text-xs
                    font-semibold
                    text-navy-700
                    transition-colors
                    hover:bg-surface-subtle
                  "
                >

                  <span>
                    Abrir checklist e evidências
                  </span>

                  <ExternalLink
                    className="h-3.5 w-3.5"
                  />

                </Link>
              )
            }

          </div>

        </section>


        <section
          className="
            overflow-hidden
            rounded-[8px]
            border border-line
            bg-white
          "
        >

          <div
            className="
              flex items-start
              justify-between
              gap-4
              border-b border-line
              px-4 py-3
            "
          >

            <div>

              <h2
                className="
                  text-sm
                  font-semibold
                  text-ink
                "
              >
                {
                  moduloFrota
                    ? 'Acompanhamento'
                    : 'Tratativa técnica'
                }
              </h2>


              <p
                className="
                  mt-0.5
                  text-xs
                  text-ink-muted
                "
              >
                {
                  moduloFrota
                    ? 'Controle, cobrança e retorno operacional da Frota.'
                    : `Execução técnica do módulo ${dados.modulo.nome}.`
                }
              </p>

            </div>


            <Wrench
              className="
                h-4 w-4
                shrink-0
                text-ink-faint
              "
            />

          </div>


          {
            encerrada
              ? (
                  <div className="p-4">

                    <div
                      className="
                        rounded-[7px]
                        border
                        border-state-ok/20
                        bg-state-ok-bg
                        p-4
                      "
                    >

                      <div
                        className="
                          flex items-center
                          gap-2
                          text-sm
                          font-semibold
                          text-state-ok
                        "
                      >

                        <CheckCircle2
                          className="h-4 w-4"
                        />

                        OS encerrada

                      </div>


                      {
                        dados.ordem
                          .observacao_final &&
                        (
                          <p
                            className="
                              mt-2
                              text-xs
                              leading-relaxed
                              text-ink-secondary
                            "
                          >
                            {
                              dados.ordem
                                .observacao_final
                            }
                          </p>
                        )
                      }

                    </div>

                  </div>
                )

              : !dados.podeEditar
                ? (
                    <div className="p-4">

                      <div
                        className="
                          rounded-[7px]
                          bg-surface-subtle
                          px-4 py-3
                          text-xs
                          text-ink-muted
                        "
                      >
                        Você possui acesso somente para consulta nesta OS.
                      </div>

                    </div>
                  )

                : moduloFrota
                  ? (
                      <div
                        className="
                          space-y-4
                          p-4
                        "
                      >

                        <div
                          className="
                            rounded-[7px]
                            border
                            border-navy-700/15
                            bg-state-info-bg
                            px-3 py-3
                          "
                        >

                          <p
                            className="
                              text-xs
                              font-semibold
                              text-navy-900
                            "
                          >
                            Controle operacional da Frota
                          </p>


                          <p
                            className="
                              mt-1
                              text-xs
                              leading-relaxed
                              text-navy-700
                            "
                          >
                            A Frota não executa a intervenção técnica. Registre cobranças, solicitações de retorno e o acompanhamento da pendência.
                          </p>

                        </div>


                        <div>

                          <label
                            htmlFor="acompanhamento-frota"
                            className="
                              text-xs
                              font-semibold
                              text-ink-secondary
                            "
                          >
                            Cobrança / acompanhamento
                          </label>


                          <textarea
                            id="acompanhamento-frota"
                            value={
                              acompanhamento
                            }
                            onChange={
                              (
                                event
                              ) =>
                                setAcompanhamento(
                                  event
                                    .target
                                    .value
                                )
                            }
                            rows={5}
                            placeholder="Ex.: solicitado posicionamento ao setor responsável; aguardando retorno sobre a pendência..."
                            className="
                              mt-1.5
                              w-full
                              resize-none
                              rounded-[7px]
                              border
                              border-line-strong
                              bg-white
                              px-3 py-2.5
                              text-sm
                              text-ink
                              outline-none
                              placeholder:text-ink-faint
                              focus:border-navy-700
                              focus:ring-2
                              focus:ring-navy-700/15
                            "
                          />

                        </div>


                        {
                          erro &&
                          (
                            <div
                              className="
                                rounded-[7px]
                                border
                                border-state-danger/20
                                bg-state-danger-bg
                                px-3 py-2.5
                                text-xs
                                text-state-danger
                              "
                            >
                              {erro}
                            </div>
                          )
                        }


                        {
                          mensagem &&
                          (
                            <div
                              className="
                                rounded-[7px]
                                border
                                border-state-ok/20
                                bg-state-ok-bg
                                px-3 py-2.5
                                text-xs
                                text-state-ok
                              "
                            >
                              {mensagem}
                            </div>
                          )
                        }


                        <Button
                          variant="primary"
                          disabled={
                            pendente ||
                            acompanhamento
                              .trim()
                              .length <
                            3
                          }
                          onClick={
                            salvarAcompanhamento
                          }
                        >
                          {
                            pendente
                              ? 'Salvando...'
                              : 'Registrar acompanhamento'
                          }
                        </Button>

                      </div>
                    )

                  : (
                      <div
                        className="
                          space-y-4
                          p-4
                        "
                      >

                        <div>

                          <label
                            htmlFor="status-os"
                            className="
                              text-xs
                              font-semibold
                              text-ink-secondary
                            "
                          >
                            Status
                          </label>


                          <select
                            id="status-os"
                            value={
                              statusSelecionado
                            }
                            onChange={
                              (
                                event
                              ) =>
                                setStatus(
                                  event
                                    .target
                                    .value as
                                    StatusOSDetalhe
                                )
                            }
                            className="
                              trz-r3-filter-select
                              mt-1.5
                              w-full
                            "
                          >

                            {
                              opcoesStatus.map(
                                (
                                  opcao
                                ) => (

                                  <option
                                    key={
                                      opcao.value
                                    }
                                    value={
                                      opcao.value
                                    }
                                  >
                                    {
                                      opcao.label
                                    }
                                  </option>
                                )
                              )
                            }

                          </select>

                        </div>


                        <div>

                          <label
                            htmlFor="tratativa-os"
                            className="
                              text-xs
                              font-semibold
                              text-ink-secondary
                            "
                          >
                            Tratativa realizada
                          </label>


                          <textarea
                            id="tratativa-os"
                            value={
                              tratativa
                            }
                            onChange={
                              (
                                event
                              ) =>
                                setTratativa(
                                  event
                                    .target
                                    .value
                                )
                            }
                            rows={4}
                            placeholder="Ex.: equipamento inspecionado, chicote revisado, aguardando substituição do módulo..."
                            className="
                              mt-1.5
                              w-full
                              resize-none
                              rounded-[7px]
                              border
                              border-line-strong
                              bg-white
                              px-3 py-2.5
                              text-sm
                              text-ink
                              outline-none
                              placeholder:text-ink-faint
                              focus:border-navy-700
                              focus:ring-2
                              focus:ring-navy-700/15
                            "
                          />

                        </div>


                        {
                          statusSelecionado ===
                            'resolvida' &&
                          (
                            <div>

                              <label
                                htmlFor="solucao-os"
                                className="
                                  text-xs
                                  font-semibold
                                  text-ink-secondary
                                "
                              >
                                Solução / conclusão
                              </label>


                              <textarea
                                id="solucao-os"
                                value={
                                  solucao
                                }
                                onChange={
                                  (
                                    event
                                  ) =>
                                    setSolucao(
                                      event
                                        .target
                                        .value
                                    )
                                }
                                rows={3}
                                placeholder="Informe a solução definitiva aplicada."
                                className="
                                  mt-1.5
                                  w-full
                                  resize-none
                                  rounded-[7px]
                                  border
                                  border-line-strong
                                  bg-white
                                  px-3 py-2.5
                                  text-sm
                                  text-ink
                                  outline-none
                                  placeholder:text-ink-faint
                                  focus:border-navy-700
                                  focus:ring-2
                                  focus:ring-navy-700/15
                                "
                              />
                              <label htmlFor="evidencia-os" className="mt-3 block text-xs font-semibold text-ink-secondary">
                                Evidência da resolução
                              </label>
                              <input id="evidencia-os" type="file" required
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                onChange={event => setEvidencia(event.target.files?.[0] ?? null)}
                                className="mt-1.5 max-w-full text-sm"
                              />

                            </div>
                          )
                        }


                        {
                          erro &&
                          (
                            <div
                              className="
                                rounded-[7px]
                                border
                                border-state-danger/20
                                bg-state-danger-bg
                                px-3 py-2.5
                                text-xs
                                text-state-danger
                              "
                            >
                              {erro}
                            </div>
                          )
                        }


                        {
                          mensagem &&
                          (
                            <div
                              className="
                                rounded-[7px]
                                border
                                border-state-ok/20
                                bg-state-ok-bg
                                px-3 py-2.5
                                text-xs
                                text-state-ok
                              "
                            >
                              {mensagem}
                            </div>
                          )
                        }


                        <Button
                          variant="primary"
                          disabled={
                            pendente ||
                            tratativa
                              .trim()
                              .length <
                              3 ||
                            (
                              statusSelecionado === 'resolvida' &&
                              (solucao.trim().length < 3 || !evidencia)
                            )
                          }
                          onClick={
                            salvar
                          }
                        >
                          {
                            pendente
                              ? 'Salvando...'
                              : 'Registrar tratativa'
                          }
                        </Button>

                      </div>
                    )
          }

        </section>

      </div>


      <section
        className="
          overflow-hidden
          rounded-[8px]
          border border-line
          bg-white
        "
      >

        <div
          className="
            flex items-center
            justify-between
            gap-4
            border-b border-line
            px-4 py-3
          "
        >

          <div>

            <h2
              className="
                text-sm
                font-semibold
                text-ink
              "
            >
              Histórico da OS
            </h2>


            <p
              className="
                mt-0.5
                text-xs
                text-ink-muted
              "
            >
              Abertura, mudanças de status, acompanhamentos e tratativas
            </p>

          </div>


          <span
            className="
              tabular
              text-xs
              text-ink-muted
            "
          >
            {
              dados.historico
                .length
            } registros
          </span>

        </div>


        {
          dados.historico
            .length ===
          0
            ? (
                <div
                  className="
                    px-6 py-10
                    text-center
                    text-xs
                    text-ink-muted
                  "
                >
                  Nenhum histórico registrado.
                </div>
              )
            : (
                <div
                  className="
                    divide-y
                    divide-line-soft
                  "
                >

                  {
                    dados.historico.map(
                      (
                        evento
                      ) => {

                        const solucaoEvento =
                          typeof evento
                            .metadata
                            ?.solucao ===
                            'string'
                            ? evento
                                .metadata
                                .solucao
                            : null


                        const semMudanca =
                          evento
                            .status_anterior ===
                          evento
                            .status_novo


                        return (
                          <div
                            key={
                              evento.id
                            }
                            className="
                              flex flex-col
                              gap-2
                              px-4 py-3
                              md:flex-row
                              md:items-start
                            "
                          >

                            <div
                              className="
                                flex min-w-0
                                flex-1 gap-3
                              "
                            >

                              <div
                                className="
                                  mt-0.5
                                  grid h-7 w-7
                                  shrink-0
                                  place-items-center
                                  rounded-[6px]
                                  bg-surface-subtle
                                  text-ink-muted
                                "
                              >

                                {
                                  semMudanca
                                    ? (
                                        <Clock
                                          className="h-3.5 w-3.5"
                                        />
                                      )
                                    : (
                                        <ArrowRight
                                          className="h-3.5 w-3.5"
                                        />
                                      )
                                }

                              </div>


                              <div className="min-w-0">

                                <div
                                  className="
                                    flex flex-wrap
                                    items-center
                                    gap-2
                                  "
                                >

                                  {
                                    semMudanca
                                      ? (
                                          <StatusDot
                                            tone="info"
                                            className="text-xs"
                                          >
                                            {
                                              formatarStatus(
                                                evento.status_novo
                                              )
                                            }
                                          </StatusDot>
                                        )
                                      : (
                                          <p
                                            className="
                                              text-xs
                                              font-semibold
                                              text-ink-secondary
                                            "
                                          >
                                            {
                                              formatarStatus(
                                                evento.status_anterior
                                              )
                                            }
                                            {' → '}
                                            {
                                              formatarStatus(
                                                evento.status_novo
                                              )
                                            }
                                          </p>
                                        )
                                  }

                                </div>


                                {
                                  evento.observacao &&
                                  (
                                    <p
                                      className="
                                        mt-1
                                        whitespace-pre-line
                                        text-xs
                                        leading-relaxed
                                        text-ink-muted
                                      "
                                    >
                                      {
                                        evento.observacao
                                      }
                                    </p>
                                  )
                                }


                                {
                                  solucaoEvento &&
                                  (
                                    <p
                                      className="
                                        mt-1
                                        text-xs
                                        font-medium
                                        text-state-ok
                                      "
                                    >
                                      Solução:{' '}
                                      {
                                        solucaoEvento
                                      }
                                    </p>
                                  )
                                }
                                {evento.status_novo === 'resolvida' && dados.ordem.evidencia_url && (
                                  <a href={dados.ordem.evidencia_url} target="_blank" rel="noreferrer"
                                    className="mt-1 inline-block text-xs font-medium text-navy-800 underline">
                                    Abrir evidência da resolução
                                  </a>
                                )}

                              </div>

                            </div>


                            <span
                              className="
                                tabular
                                whitespace-nowrap
                                text-[10px]
                                text-ink-faint
                              "
                            >
                              {
                                formatarDataHora(
                                  evento.criado_em
                                )
                              }
                            </span>

                          </div>
                        )
                      }
                    )
                  }

                </div>
              )
        }

      </section>

    </div>
  )
}
