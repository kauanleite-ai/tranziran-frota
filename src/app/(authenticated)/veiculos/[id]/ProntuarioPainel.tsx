import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileClock,
  Gauge,
  History,
  ShieldAlert,
  User,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader } from '@/components/ui/Card'
import { STATUS_OPERACIONAL_LABEL } from '@/lib/constants'
import { formatarData, formatarDataHora, formatarKm } from '@/utils'

type EventoVidaRaw = {
  id: string
  tipo_evento: string
  titulo: string
  descricao: string | null
  origem_tipo: string | null
  origem_id: string | null
  km: number | null
  data_evento: string
}

type OrdemResumo = {
  id: string
  numero: number
  titulo: string
  descricao: string | null
  prioridade: 'baixa' | 'media' | 'alta' | 'critica'
  status:
    | 'aberta'
    | 'triagem'
    | 'em_execucao'
    | 'aguardando_peca'
    | 'aguardando_terceiro'
    | 'aguardando_validacao'
    | 'concluida'
    | 'cancelada'
  bloqueia_veiculo: boolean
  km_abertura: number | null
  prazo_em: string | null
  criado_em: string
}

type ChecklistRaw = {
  id: string
  tipo: string
  status: string
  km: number | null
  data_inicio: string
  data_conclusao: string | null
  criado_em: string
}

type AuditoriaRaw = {
  id: string
  status: string
  km: number | null
  data_inicio: string
  data_conclusao: string | null
  criado_em: string
}

type OcorrenciaRaw = {
  id: string
  numero: number
  descricao: string
  gravidade: string
  status: string
  bloqueante: boolean
  criado_em: string
}

type VinculoRaw = {
  id: string
  ativo: boolean
  data_inicio: string
  motoristas: {
    id: string
    nome: string
    matricula: string
  } | null
}

type VeiculoOperacional = {
  status_operacional: string
  bloqueado_checklist: boolean
  bloqueio_motivo: string | null
  km_atual: number | null
}

type TimelineItem = {
  id: string
  categoria:
    | 'evento'
    | 'checklist'
    | 'auditoria'
    | 'ocorrencia'
    | 'motorista'
  titulo: string
  descricao: string | null
  data: string
  km: number | null
  href: string | null
  destaque:
    | 'neutro'
    | 'sucesso'
    | 'atencao'
    | 'critico'
}

const STATUS_OT_LABEL: Record<
  OrdemResumo['status'],
  string
> = {
  aberta: 'Aberta',
  triagem: 'Em triagem',
  em_execucao: 'Em execução',
  aguardando_peca: 'Aguardando peça',
  aguardando_terceiro: 'Aguardando terceiro',
  aguardando_validacao: 'Aguardando validação',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
}

const PRIORIDADE_LABEL: Record<
  OrdemResumo['prioridade'],
  string
> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  critica: 'Crítica',
}

function statusOperacionalVariant(
  status: string
):
  | 'green'
  | 'red'
  | 'yellow'
  | 'blue'
  | 'gray'
  | 'orange' {

  if (status === 'liberado') {
    return 'green'
  }

  if (status === 'em_oficina') {
    return 'red'
  }

  if (
    status ===
    'resolvido_aguardando_validacao'
  ) {
    return 'blue'
  }

  if (
    status === 'encaminhado_manutencao' ||
    status ===
      'aguardando_devolutiva_manutencao'
  ) {
    return 'orange'
  }

  if (
    status === 'aguardando_envio_oficina' ||
    status === 'nao_conformidade_aberta'
  ) {
    return 'yellow'
  }

  return 'gray'
}

function statusOTVariant(
  status: OrdemResumo['status']
):
  | 'green'
  | 'red'
  | 'yellow'
  | 'blue'
  | 'gray'
  | 'orange' {

  if (status === 'concluida') {
    return 'green'
  }

  if (status === 'cancelada') {
    return 'gray'
  }

  if (status === 'em_execucao') {
    return 'blue'
  }

  if (status === 'aguardando_validacao') {
    return 'orange'
  }

  if (
    status === 'aguardando_peca' ||
    status === 'aguardando_terceiro'
  ) {
    return 'yellow'
  }

  return 'gray'
}

function prioridadeVariant(
  prioridade: OrdemResumo['prioridade']
):
  | 'green'
  | 'red'
  | 'yellow'
  | 'gray' {

  if (prioridade === 'critica') {
    return 'red'
  }

  if (prioridade === 'alta') {
    return 'yellow'
  }

  if (prioridade === 'baixa') {
    return 'green'
  }

  return 'gray'
}

function tipoChecklistLabel(
  tipo: string
) {

  const labels: Record<string, string> = {
    base: 'Base',
    saida: 'Saída',
    retorno: 'Retorno',
  }

  return labels[tipo] ?? tipo
}

function formatarMomento(
  data: string
) {

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(data)
  ) {

    return formatarData(
      `${data}T12:00:00`
    )
  }

  return formatarDataHora(data)
}

function timelineVisual(
  item: TimelineItem
): {
  Icone: LucideIcon
  classe: string
} {

  if (
    item.categoria === 'checklist'
  ) {

    return {
      Icone: ClipboardCheck,
      classe:
        'bg-blue-50 border-blue-100 text-blue-600',
    }
  }

  if (
    item.categoria === 'auditoria'
  ) {

    return {
      Icone: FileClock,
      classe:
        'bg-purple-50 border-purple-100 text-purple-600',
    }
  }

  if (
    item.categoria === 'ocorrencia'
  ) {

    return {
      Icone: AlertTriangle,

      classe:
        item.destaque === 'critico'
          ? 'bg-red-50 border-red-100 text-red-600'
          : 'bg-orange-50 border-orange-100 text-orange-600',
    }
  }

  if (
    item.categoria === 'motorista'
  ) {

    return {
      Icone: User,
      classe:
        'bg-slate-50 border-slate-200 text-slate-500',
    }
  }

  if (
    item.destaque === 'critico'
  ) {

    return {
      Icone: ShieldAlert,
      classe:
        'bg-red-50 border-red-100 text-red-600',
    }
  }

  if (
    item.destaque === 'sucesso'
  ) {

    return {
      Icone: CheckCircle2,
      classe:
        'bg-green-50 border-green-100 text-green-600',
    }
  }

  return {
    Icone: Activity,
    classe:
      'bg-slate-50 border-slate-200 text-slate-500',
  }
}

export async function ProntuarioPainel({
  veiculoId,
}: {
  veiculoId: string
}) {

  const supabase =
    await createClient()

  const [
    veiculoResult,
    eventosResult,
    ordensResult,
    checklistsResult,
    auditoriasResult,
    ocorrenciasResult,
    vinculosResult,
  ] = await Promise.all([

    supabase
      .from('veiculos')
      .select(`
        status_operacional,
        bloqueado_checklist,
        bloqueio_motivo,
        km_atual
      `)
      .eq('id', veiculoId)
      .maybeSingle(),

    supabase
      .from('eventos_vida')
      .select(`
        id,
        tipo_evento,
        titulo,
        descricao,
        origem_tipo,
        origem_id,
        km,
        data_evento
      `)
      .eq(
        'veiculo_id',
        veiculoId
      )
      .order(
        'data_evento',
        {
          ascending: false,
        }
      )
      .limit(100),

    supabase
      .from('ordens_trabalho')
      .select(`
        id,
        numero,
        titulo,
        descricao,
        prioridade,
        status,
        bloqueia_veiculo,
        km_abertura,
        prazo_em,
        criado_em
      `)
      .eq(
        'veiculo_id',
        veiculoId
      )
      .order(
        'criado_em',
        {
          ascending: false,
        }
      )
      .limit(100),

    supabase
      .from('checklists')
      .select(`
        id,
        tipo,
        status,
        km,
        data_inicio,
        data_conclusao,
        criado_em
      `)
      .eq(
        'veiculo_id',
        veiculoId
      )
      .order(
        'criado_em',
        {
          ascending: false,
        }
      )
      .limit(50),

    supabase
      .from('auditorias')
      .select(`
        id,
        status,
        km,
        data_inicio,
        data_conclusao,
        criado_em
      `)
      .eq(
        'veiculo_id',
        veiculoId
      )
      .order(
        'criado_em',
        {
          ascending: false,
        }
      )
      .limit(50),

    supabase
      .from('ocorrencias')
      .select(`
        id,
        numero,
        descricao,
        gravidade,
        status,
        bloqueante,
        criado_em
      `)
      .eq(
        'veiculo_id',
        veiculoId
      )
      .order(
        'criado_em',
        {
          ascending: false,
        }
      )
      .limit(50),

    supabase
      .from(
        'veiculo_motorista_vinculos'
      )
      .select(`
        id,
        ativo,
        data_inicio,
        motoristas(
          id,
          nome,
          matricula
        )
      `)
      .eq(
        'veiculo_id',
        veiculoId
      )
      .order(
        'data_inicio',
        {
          ascending: false,
        }
      )
      .limit(50),
  ])

  if (veiculoResult.error) {

    console.error(
      'Erro ao carregar estado operacional:',
      veiculoResult.error
    )
  }

  if (eventosResult.error) {

    console.error(
      'Erro ao carregar eventos de vida:',
      eventosResult.error
    )
  }

  if (ordensResult.error) {

    console.error(
      'Erro ao carregar OTs:',
      ordensResult.error
    )
  }

  if (checklistsResult.error) {

    console.error(
      'Erro ao carregar checklists:',
      checklistsResult.error
    )
  }

  if (auditoriasResult.error) {

    console.error(
      'Erro ao carregar auditorias:',
      auditoriasResult.error
    )
  }

  if (ocorrenciasResult.error) {

    console.error(
      'Erro ao carregar ocorrências:',
      ocorrenciasResult.error
    )
  }

  if (vinculosResult.error) {

    console.error(
      'Erro ao carregar vínculos de motorista:',
      vinculosResult.error
    )
  }

  const veiculo =
    veiculoResult.data as unknown as VeiculoOperacional | null

  const eventos =
    (eventosResult.data ?? []) as unknown as EventoVidaRaw[]

  const ordens =
    (ordensResult.data ?? []) as unknown as OrdemResumo[]

  const checklists =
    (checklistsResult.data ?? []) as unknown as ChecklistRaw[]

  const auditorias =
    (auditoriasResult.data ?? []) as unknown as AuditoriaRaw[]

  const ocorrencias =
    (ocorrenciasResult.data ?? []) as unknown as OcorrenciaRaw[]

  const vinculos =
    (vinculosResult.data ?? []) as unknown as VinculoRaw[]


  const origensV2 = new Set(
    eventos
      .filter(
        (evento) =>
          evento.origem_tipo &&
          evento.origem_id
      )
      .map(
        (evento) =>
          `${evento.origem_tipo}:${evento.origem_id}`
      )
  )

  const timeline: TimelineItem[] = [

    ...eventos.map<TimelineItem>(
      (evento) => ({

        id:
          `evento-${evento.id}`,

        categoria:
          'evento',

        titulo:
          evento.titulo,

        descricao:
          evento.descricao,

        data:
          evento.data_evento,

        km:
          evento.km,

        href:
          null,

        destaque:
          evento.tipo_evento.includes(
            'bloque'
          ) ||
          evento.tipo_evento.includes(
            'crit'
          )
            ? 'critico'

            : evento.tipo_evento.includes(
                'libera'
              ) ||
              evento.tipo_evento.includes(
                'concl'
              )
              ? 'sucesso'
              : 'neutro',
      })
    ),


    ...checklists

      .filter(
        (checklist) =>
          !origensV2.has(
            `checklist:${checklist.id}`
          )
      )

      .map<TimelineItem>(
        (checklist) => ({

          id:
            `checklist-${checklist.id}`,

          categoria:
            'checklist',

          titulo:
            `Checklist ${tipoChecklistLabel(
              checklist.tipo
            )}`,

          descricao:
            `Status: ${checklist.status.replaceAll(
              '_',
              ' '
            )}`,

          data:
            checklist.data_conclusao ??
            checklist.data_inicio ??
            checklist.criado_em,

          km:
            checklist.km,

          href:
            `/checklists/${checklist.id}`,

          destaque:
            checklist.status ===
            'concluido'
              ? 'sucesso'
              : 'neutro',
        })
      ),


    ...auditorias

      .filter(
        (auditoria) =>
          !origensV2.has(
            `auditoria:${auditoria.id}`
          )
      )

      .map<TimelineItem>(
        (auditoria) => ({

          id:
            `auditoria-${auditoria.id}`,

          categoria:
            'auditoria',

          titulo:
            'Auditoria do veículo',

          descricao:
            `Status: ${auditoria.status.replaceAll(
              '_',
              ' '
            )}`,

          data:
            auditoria.data_conclusao ??
            auditoria.data_inicio ??
            auditoria.criado_em,

          km:
            auditoria.km,

          href:
            `/auditorias/${auditoria.id}`,

          destaque:
            auditoria.status ===
            'concluida'
              ? 'sucesso'
              : 'atencao',
        })
      ),


    ...ocorrencias

      .filter(
        (ocorrencia) =>
          !origensV2.has(
            `ocorrencia:${ocorrencia.id}`
          )
      )

      .map<TimelineItem>(
        (ocorrencia) => ({

          id:
            `ocorrencia-${ocorrencia.id}`,

          categoria:
            'ocorrencia',

          titulo:
            `Ocorrência #${ocorrencia.numero}`,

          descricao:
            ocorrencia.descricao,

          data:
            ocorrencia.criado_em,

          km:
            null,

          href:
            `/ocorrencias/${ocorrencia.id}`,

          destaque:
            ocorrencia.gravidade ===
            'critica'
              ? 'critico'

              : ocorrencia.gravidade ===
                'alta'
                ? 'atencao'
                : 'neutro',
        })
      ),


    ...vinculos.map<TimelineItem>(
      (vinculo) => ({

        id:
          `motorista-${vinculo.id}`,

        categoria:
          'motorista',

        titulo:
          vinculo.ativo
            ? 'Motorista atual vinculado'
            : 'Vínculo de motorista',

        descricao:
          vinculo.motoristas
            ? `${vinculo.motoristas.nome} · Matrícula ${vinculo.motoristas.matricula}`
            : 'Motorista não identificado',

        data:
          vinculo.data_inicio,

        km:
          null,

        href:
          null,

        destaque:
          vinculo.ativo
            ? 'sucesso'
            : 'neutro',
      })
    ),
  ]

    .filter(
      (item) =>
        Boolean(item.data)
    )

    .sort(
      (a, b) =>
        new Date(
          b.data
        ).getTime() -
        new Date(
          a.data
        ).getTime()
    )

    .slice(
      0,
      100
    )


  const ordensAbertas =
    ordens.filter(
      (ordem) =>
        ordem.status !==
          'concluida' &&
        ordem.status !==
          'cancelada'
    )


  const ocorrenciasAtivas =
    ocorrencias.filter(
      (ocorrencia) =>
        ocorrencia.status !==
          'resolvida' &&
        ocorrencia.status !==
          'cancelada'
    )


  const statusOperacional =
    veiculo?.status_operacional ??
    'não informado'


  const statusOperacionalLabel =
    STATUS_OPERACIONAL_LABEL[
      statusOperacional as keyof
        typeof STATUS_OPERACIONAL_LABEL
    ] ??
    statusOperacional


  return (
    <div className="space-y-4">

      <div
        className="
          grid
          grid-cols-1
          sm:grid-cols-2
          xl:grid-cols-4
          gap-4
        "
      >

        <Card padding="sm">

          <div
            className="
              flex
              items-center
              gap-3
            "
          >

            <div
              className="
                w-10
                h-10
                rounded-lg
                bg-slate-100
                flex
                items-center
                justify-center
              "
            >

              <Gauge
                className="
                  w-5
                  h-5
                  text-slate-600
                "
              />

            </div>

            <div>

              <p
                className="
                  text-xs
                  font-medium
                  text-slate-400
                "
              >
                Status operacional
              </p>

              <div className="mt-1">

                <Badge
                  variant={
                    statusOperacionalVariant(
                      statusOperacional
                    )
                  }
                >
                  {
                    statusOperacionalLabel
                  }
                </Badge>

              </div>

            </div>

          </div>

        </Card>


        <Card padding="sm">

          <div
            className="
              flex
              items-center
              gap-3
            "
          >

            <div
              className="
                w-10
                h-10
                rounded-lg
                bg-blue-50
                flex
                items-center
                justify-center
              "
            >

              <Wrench
                className="
                  w-5
                  h-5
                  text-blue-600
                "
              />

            </div>

            <div>

              <p
                className="
                  text-xs
                  font-medium
                  text-slate-400
                "
              >
                OTs abertas
              </p>

              <p
                className="
                  text-lg
                  font-semibold
                  text-slate-900
                "
              >
                {
                  ordensAbertas.length
                }
              </p>

            </div>

          </div>

        </Card>


        <Card padding="sm">

          <div
            className="
              flex
              items-center
              gap-3
            "
          >

            <div
              className="
                w-10
                h-10
                rounded-lg
                bg-orange-50
                flex
                items-center
                justify-center
              "
            >

              <AlertTriangle
                className="
                  w-5
                  h-5
                  text-orange-600
                "
              />

            </div>

            <div>

              <p
                className="
                  text-xs
                  font-medium
                  text-slate-400
                "
              >
                Ocorrências ativas
              </p>

              <p
                className="
                  text-lg
                  font-semibold
                  text-slate-900
                "
              >
                {
                  ocorrenciasAtivas.length
                }
              </p>

            </div>

          </div>

        </Card>


        <Card padding="sm">

          <div
            className="
              flex
              items-center
              gap-3
            "
          >

            <div
              className="
                w-10
                h-10
                rounded-lg
                bg-purple-50
                flex
                items-center
                justify-center
              "
            >

              <History
                className="
                  w-5
                  h-5
                  text-purple-600
                "
              />

            </div>

            <div>

              <p
                className="
                  text-xs
                  font-medium
                  text-slate-400
                "
              >
                Eventos consolidados
              </p>

              <p
                className="
                  text-lg
                  font-semibold
                  text-slate-900
                "
              >
                {
                  timeline.length
                }
              </p>

            </div>

          </div>

        </Card>

      </div>


      {
        veiculo?.bloqueado_checklist &&
        (
          <div
            className="
              rounded-xl
              border
              border-red-200
              bg-red-50
              px-4
              py-3
              flex
              items-start
              gap-3
            "
          >

            <ShieldAlert
              className="
                w-5
                h-5
                text-red-600
                mt-0.5
                shrink-0
              "
            />

            <div>

              <p
                className="
                  text-sm
                  font-semibold
                  text-red-800
                "
              >
                Ativo com bloqueio operacional
              </p>

              <p
                className="
                  text-sm
                  text-red-700
                  mt-0.5
                "
              >
                {
                  veiculo.bloqueio_motivo ||
                  'Existe uma pendência bloqueante vinculada a este veículo.'
                }
              </p>

            </div>

          </div>
        )
      }


      <div
        className="
          grid
          grid-cols-1
          xl:grid-cols-3
          gap-4
          items-start
        "
      >

        <Card
          className="
            xl:col-span-2
          "
        >

          <CardHeader
            title="Linha de Vida do Ativo"
            description="Histórico cronológico consolidado do veículo"
          />


          {
            timeline.length === 0
              ? (

                <div
                  className="
                    flex
                    flex-col
                    items-center
                    justify-center
                    py-12
                    text-center
                  "
                >

                  <History
                    className="
                      w-9
                      h-9
                      text-slate-200
                      mb-3
                    "
                  />

                  <p
                    className="
                      text-sm
                      font-medium
                      text-slate-600
                    "
                  >
                    Nenhum evento registrado ainda
                  </p>

                  <p
                    className="
                      text-xs
                      text-slate-400
                      mt-1
                      max-w-md
                    "
                  >
                    Novos eventos operacionais passarão a compor automaticamente o prontuário deste ativo.
                  </p>

                </div>

              )
              : (

                <div className="relative">

                  <div
                    className="
                      absolute
                      left-5
                      top-4
                      bottom-4
                      w-px
                      bg-slate-200
                    "
                  />

                  <div className="space-y-1">

                    {
                      timeline.map(
                        (item) => {

                          const visual =
                            timelineVisual(
                              item
                            )

                          const Icone =
                            visual.Icone

                          return (

                            <div
                              key={item.id}
                              className="
                                relative
                                flex
                                gap-4
                                py-3
                              "
                            >

                              <div
                                className={`
                                  relative
                                  z-10
                                  w-10
                                  h-10
                                  rounded-full
                                  border
                                  flex
                                  items-center
                                  justify-center
                                  shrink-0
                                  ${visual.classe}
                                `}
                              >

                                <Icone
                                  className="
                                    w-4
                                    h-4
                                  "
                                />

                              </div>


                              <div
                                className="
                                  min-w-0
                                  flex-1
                                  rounded-lg
                                  border
                                  border-slate-100
                                  bg-slate-50/60
                                  px-4
                                  py-3
                                "
                              >

                                <div
                                  className="
                                    flex
                                    flex-col
                                    md:flex-row
                                    md:items-start
                                    md:justify-between
                                    gap-2
                                  "
                                >

                                  <div className="min-w-0">

                                    {
                                      item.href
                                        ? (

                                          <Link
                                            href={
                                              item.href
                                            }
                                            className="
                                              text-sm
                                              font-semibold
                                              text-slate-900
                                              hover:text-blue-700
                                            "
                                          >
                                            {
                                              item.titulo
                                            }
                                          </Link>

                                        )
                                        : (

                                          <p
                                            className="
                                              text-sm
                                              font-semibold
                                              text-slate-900
                                            "
                                          >
                                            {
                                              item.titulo
                                            }
                                          </p>
                                        )
                                    }


                                    {
                                      item.descricao &&
                                      (

                                        <p
                                          className="
                                            text-sm
                                            text-slate-500
                                            mt-1
                                            whitespace-pre-line
                                          "
                                        >
                                          {
                                            item.descricao
                                          }
                                        </p>

                                      )
                                    }

                                  </div>


                                  <div
                                    className="
                                      md:text-right
                                      shrink-0
                                    "
                                  >

                                    <p
                                      className="
                                        text-xs
                                        font-medium
                                        text-slate-500
                                      "
                                    >
                                      {
                                        formatarMomento(
                                          item.data
                                        )
                                      }
                                    </p>


                                    {
                                      item.km !== null &&
                                      (

                                        <p
                                          className="
                                            text-[11px]
                                            text-slate-400
                                            mt-0.5
                                          "
                                        >
                                          {
                                            formatarKm(
                                              item.km
                                            )
                                          }
                                        </p>

                                      )
                                    }

                                  </div>

                                </div>

                              </div>

                            </div>

                          )
                        }
                      )
                    }

                  </div>

                </div>
              )
          }

        </Card>


        <Card>

          <CardHeader
            title="Ordens de Trabalho"
            description="Pendências operacionais do ativo"
          />


          {
            ordensAbertas.length === 0
              ? (

                <div
                  className="
                    flex
                    flex-col
                    items-center
                    justify-center
                    py-9
                    text-center
                  "
                >

                  <CheckCircle2
                    className="
                      w-8
                      h-8
                      text-green-200
                      mb-2
                    "
                  />

                  <p
                    className="
                      text-sm
                      font-medium
                      text-slate-600
                    "
                  >
                    Nenhuma OT aberta
                  </p>

                  <p
                    className="
                      text-xs
                      text-slate-400
                      mt-1
                    "
                  >
                    O ativo não possui ordem de trabalho pendente no core V2.
                  </p>

                </div>

              )
              : (

                <div className="space-y-3">

                  {
                    ordensAbertas

                      .slice(
                        0,
                        8
                      )

                      .map(
                        (ordem) => (

                          <div
                            key={
                              ordem.id
                            }
                            className="
                              rounded-lg
                              border
                              border-slate-200
                              p-3
                            "
                          >

                            <div
                              className="
                                flex
                                flex-wrap
                                items-center
                                gap-1.5
                              "
                            >

                              <span
                                className="
                                  text-[11px]
                                  font-mono
                                  font-semibold
                                  text-slate-400
                                "
                              >
                                OT #{ordem.numero}
                              </span>


                              <Badge
                                variant={
                                  statusOTVariant(
                                    ordem.status
                                  )
                                }
                              >
                                {
                                  STATUS_OT_LABEL[
                                    ordem.status
                                  ]
                                }
                              </Badge>


                              <Badge
                                variant={
                                  prioridadeVariant(
                                    ordem.prioridade
                                  )
                                }
                              >
                                {
                                  PRIORIDADE_LABEL[
                                    ordem.prioridade
                                  ]
                                }
                              </Badge>


                              {
                                ordem.bloqueia_veiculo &&
                                (
                                  <Badge variant="red">
                                    Bloqueante
                                  </Badge>
                                )
                              }

                            </div>


                            <p
                              className="
                                text-sm
                                font-semibold
                                text-slate-900
                                mt-2
                              "
                            >
                              {
                                ordem.titulo
                              }
                            </p>


                            {
                              ordem.descricao &&
                              (

                                <p
                                  className="
                                    text-xs
                                    text-slate-500
                                    mt-1
                                    line-clamp-3
                                  "
                                >
                                  {
                                    ordem.descricao
                                  }
                                </p>

                              )
                            }


                            <div
                              className="
                                mt-2
                                pt-2
                                border-t
                                border-slate-100
                                text-[11px]
                                text-slate-400
                                space-y-0.5
                              "
                            >

                              <p>
                                Aberta em {
                                  formatarDataHora(
                                    ordem.criado_em
                                  )
                                }
                              </p>


                              {
                                ordem.prazo_em &&
                                (
                                  <p>
                                    Prazo: {
                                      formatarDataHora(
                                        ordem.prazo_em
                                      )
                                    }
                                  </p>
                                )
                              }


                              {
                                ordem.km_abertura !== null &&
                                (
                                  <p>
                                    {
                                      formatarKm(
                                        ordem.km_abertura
                                      )
                                    }
                                  </p>
                                )
                              }

                            </div>

                          </div>

                        )
                      )
                  }

                </div>
              )
          }

        </Card>

      </div>

    </div>
  )
}