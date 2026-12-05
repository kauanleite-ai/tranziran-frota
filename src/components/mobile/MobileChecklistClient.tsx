'use client'

import Link from 'next/link'
import {
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  ArrowRight,
  Car,
  Check,
  ClipboardList,
  Gauge,
  Loader2,
  Search,
  ShieldAlert,
  Truck,
} from 'lucide-react'

import {
  dadosParaIniciarChecklist,
  type PendenciaAtivaChecklist,
} from '@/lib/actions/checklists'

import {
  useToast,
} from '@/components/ui/Toast'

import {
  MobileChecklistWizard,
} from './MobileChecklistWizard'
import { MobileDraftPhotoScope } from './MobileDraftPhotoScope'
import { MobileDriverPicker } from './MobileDriverPicker'
import { getBrowserChecklistDraftRepository } from '@/lib/checklist-drafts/indexed-db'
import { assertMobileDraftResume, decodeMobileDraftSnapshot, type MobileDraftHeader } from '@/lib/checklist-drafts/mobile-snapshot'
import { assertNoProtectedDraft, initialMobileDraft } from '@/lib/checklist-drafts/mobile-session'
import { obterDonoDaTentativa } from '@/lib/enviar-checklist-online'
import { readChecklistAttempt } from '@/lib/checklist-submission-attempt'
import type { ChecklistDraft } from '@/lib/checklist-drafts/repository'

import {
  TIPO_VEICULO_LABEL,
} from '@/lib/constants'


type Veiculo = {

  id:
    string

  placa:
    string

  codigo_frota:
    string |
    null

  tipo:
    string

  km_atual:
    number |
    null

  checklist_base_concluido:
    boolean

  bloqueado_checklist?:
    boolean

  status_operacional?:
    string

  bloqueio_motivo?:
    string |
    null

  motorista_sugerido_id?:
    string |
    null
}


type Motorista = {

  id:
    string

  nome:
    string

  matricula:
    string
}


type Item = {
  documento_central?: import('@/types/checklist-documentos').DocumentoChecklistCentral | null

  id:
    string

  nome:
    string

  descricao:
    string |
    null

  exige_foto:
    boolean

  exige_obs_se_nao_ok:
    boolean

  item_critico:
    boolean
}


type Categoria = {

  id:
    string

  nome:
    string

  descricao:
    string |
    null

  checklist_items:
    Item[]
}


type NaturezaChecklist =
  | 'inicial'
  | 'periodico'
  | 'operacional'


type ContextoChecklist = {

  contexto_id:
    string

  contexto_codigo:
    string

  contexto_nome:
    string

  contexto_descricao:
    string |
    null

  natureza:
    NaturezaChecklist

  padrao:
    boolean
}


type ConfiguracaoChecklist = {

  perfil: {

    id:
      string

    codigo:
      string

    nome:
      string

    layout_mobile:
      string

    controlador_modulo_id:
      string |
      null

    intervalo_dias:
      number
  }

  contextos_disponiveis:
    ContextoChecklist[]
}


/*
 * P5.6-A - INICIALIZACAO INTELIGENTE
 * P5.6-B - PENDENCIA NO ITEM
 *
 * O wizard recebe a configuracao efetiva que veio do perfil
 * do veiculo. Ele nao tenta deduzir template pelo tipo.
 */
type WizardData = {
  draft: ChecklistDraft

  veiculoId:
    string

  motoristaId:
    string

  tipo:
    NaturezaChecklist

  checklistPerfilId:
    string

  perfilCodigo:
    string

  perfilNome:
    string

  layoutMobile:
    string

  contextoId:
    string

  contextoNome:
    string

  km:
    number

  kmOrigem: 'questar' | 'manual' | 'nao_aplica'
  kmLeituraId: string | null
  kmJustificativa: string

  templateVersionId:
    string

  categorias:
    Categoria[]

  pendenciasAtivas:
    PendenciaAtivaChecklist[]

  veiculoResumo: {

    placa:
      string

    codigo_frota:
      string |
      null

    tipo:
      string
  }

  motoristaResumo: {

    nome:
      string

    matricula:
      string

  } | null

  dataHoraInicio:
    string
}


interface Props {
  userId: string
  authorizedProfileCode: string
  resumeId?: string

  veiculos:
    Veiculo[]

  motoristas:
    Motorista[]

  veiculoPreSelecionado?:
    string
}


export function MobileChecklistClient({
  veiculos,
  motoristas,
  veiculoPreSelecionado,
  userId, authorizedProfileCode, resumeId,
}: Props) {

  const {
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
    veiculoId,
    setVeiculoId,
  ] =
    useState(
      veiculoPreSelecionado ??
      ''
    )


  const [
    motoristaId,
    setMotoristaId,
  ] =
    useState('')


  const [
    natureza,
    setNatureza,
  ] =
    useState<
      NaturezaChecklist
    >(
      'periodico'
    )


  const [
    contextoId,
    setContextoId,
  ] =
    useState('')


  const [
    configuracao,
    setConfiguracao,
  ] =
    useState<
      ConfiguracaoChecklist |
      null
    >(
      null
    )


  const [
    carregandoConfiguracao,
    setCarregandoConfiguracao,
  ] =
    useState(false)


  const [
    km,
    setKm,
  ] =
    useState('')


  const [kmOrigem, setKmOrigem] = useState<'questar' | 'manual' | 'nao_aplica'>('manual')
  const [kmLeituraId, setKmLeituraId] = useState<string | null>(null)
  const [kmCapturadoEm, setKmCapturadoEm] = useState<string | null>(null)
  const [kmJustificativa, setKmJustificativa] = useState('')

  const [
    carregando,
    setCarregando,
  ] =
    useState(false)


  const [
    wizard,
    setWizard,
  ] =
    useState<
      WizardData |
      null
    >(
      null
    )


  const [duplicateDrafts, setDuplicateDrafts] = useState<ChecklistDraft[]>([])
  const starting = useRef(false)

  const veiculoSelecionado =
    veiculos.find(
      (
        veiculo
      ) =>
        veiculo.id ===
        veiculoId
    )


  const veiculosFiltrados =
    useMemo(
      () => {

        const termo =
          busca
            .trim()
            .toLowerCase()


        const lista =
          termo
            ? veiculos.filter(
                (
                  veiculo
                ) =>
                  veiculo.placa
                    .toLowerCase()
                    .includes(
                      termo
                    ) ||
                  (
                    veiculo.codigo_frota ??
                    ''
                  )
                    .toLowerCase()
                    .includes(
                      termo
                    )
              )
            : veiculos


        return lista.slice(
          0,
          80
        )
      },
      [
        busca,
        veiculos,
      ]
    )


  const naturezasDisponiveis =
    useMemo(
      () => {

        const valores =
          configuracao
            ?.contextos_disponiveis
            .map(
              (
                item
              ) =>
                item.natureza
            ) ??
          []

        return [
          ...new Set(
            valores
          ),
        ]
      },
      [
        configuracao,
      ]
    )


  const contextosDaNatureza =
    useMemo(
      () =>

        configuracao
          ?.contextos_disponiveis
          .filter(
            (
              item
            ) =>
              item.natureza ===
              natureza
          ) ??
        [],

      [
        configuracao,
        natureza,
      ]
    )


  function alterarNatureza(
    novaNatureza:
      NaturezaChecklist
  ) {

    setNatureza(
      novaNatureza
    )


    const candidatos =
      configuracao
        ?.contextos_disponiveis
        .filter(
          (
            item
          ) =>
            item.natureza ===
            novaNatureza
        ) ??
      []


    const selecionado =
      candidatos.find(
        (
          item
        ) =>
          item.padrao
      ) ??
      candidatos[0]


    setContextoId(
      selecionado
        ?.contexto_id ??
      ''
    )
  }

  async function selecionarVeiculo(
    id:
      string
  ) {

    const veiculo =
      veiculos.find(
        (
          item
        ) =>
          item.id ===
          id
      )


    setVeiculoId(
      id
    )

    setMotoristaId(
      veiculo?.motorista_sugerido_id ??
      ''
    )

    setConfiguracao(
      null
    )

    setContextoId(
      ''
    )


    if (!veiculo) {
      return
    }


    setKm('')
    setKmOrigem('manual')
    setKmLeituraId(null)
    setKmCapturadoEm(null)
    setKmJustificativa('')


    setCarregandoConfiguracao(
      true
    )


    try {

      /*
       * Primeira leitura:
       *
       * veiculo
       *   -> perfil
       *   -> template
       *   -> naturezas
       *   -> contextos
       *
       * O backend devolve a opcao padrao do perfil.
       */
      const resultado =
        await dadosParaIniciarChecklist(
          id
        )


      // Só preenche automaticamente quando há leitura Questar válida
      // e auditável. O KM do cadastro isoladamente nao é fonte automática.
      if (resultado.perfil.codigo === 'carreta_p4') {
        setKm('0')
        setKmOrigem('nao_aplica')
        setKmLeituraId(null)
        setKmCapturadoEm(null)
      } else if (resultado.leitura_km) {
        setKm(String(resultado.leitura_km.km))
        setKmOrigem('questar')
        setKmLeituraId(resultado.leitura_km.id)
        setKmCapturadoEm(resultado.leitura_km.capturado_em)
      } else {
        setKm('')
        setKmOrigem('manual')
        setKmLeituraId(null)
        setKmCapturadoEm(null)
      }

      setConfiguracao({

        perfil: {

          id:
            resultado.perfil.id,

          codigo:
            resultado.perfil.codigo,

          nome:
            resultado.perfil.nome,

          layout_mobile:
            resultado
              .perfil
              .layout_mobile,

          controlador_modulo_id:
            resultado
              .perfil
              .controlador_modulo_id,

          intervalo_dias:
            resultado
              .perfil
              .intervalo_dias,
        },

        contextos_disponiveis:
          resultado
            .contextos_disponiveis as
              ContextoChecklist[],
      })


      setNatureza(
        resultado.natureza as
          NaturezaChecklist
      )


      setContextoId(
        resultado
          .contexto
          .contexto_id
      )
    }
    catch (
      err
    ) {

      setConfiguracao(
        null
      )

      setContextoId(
        ''
      )


      toastError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar configuração do checklist.'
      )
    }
    finally {

      setCarregandoConfiguracao(
        false
      )
    }
  }


  async function retomar(draftId: string) {
    if (!draftId || starting.current) return
    starting.current = true
    setCarregando(true)
    try {
      if (await obterDonoDaTentativa() !== userId) throw new Error('Sessão alterada. Entre novamente.')
      const repository = getBrowserChecklistDraftRepository()
      await assertNoProtectedDraft(repository, userId)
      if (readChecklistAttempt(window.sessionStorage, userId)) throw new Error('Confirme o envio anterior antes de retomar.')
      const draft = await repository.get(userId, draftId)
      if (!draft) throw new Error('Rascunho não encontrado neste dispositivo.')
      const snapshot = decodeMobileDraftSnapshot(draft.payload)
      const vehicle = veiculos.find(item => item.id === snapshot.vehicleId)
      const driver = motoristas.find(item => item.id === snapshot.driverId)
      if (!vehicle || snapshot.profileCode !== authorizedProfileCode) throw new Error('Veículo ou perfil fora do acesso atual.')
      const result = await dadosParaIniciarChecklist(snapshot.vehicleId, snapshot.nature, snapshot.contextId)
      const categorias = result.categorias as Categoria[]
      const pendenciasAtivas = (result.pendencias_ativas ?? []) as PendenciaAtivaChecklist[]
      assertMobileDraftResume(draft, {
        userId, allowedVehicleIds: veiculos.map(item => item.id), allowedDriverIds: motoristas.map(item => item.id),
        profileId: result.perfil.id, profileCode: result.perfil.codigo, templateVersionId: result.template_version_id,
        contextId: result.contexto.contexto_id, nature: result.natureza as NaturezaChecklist,
        categoryCount: categorias.length, editableItemIds: categorias.flatMap(category => category.checklist_items.filter(item => !item.documento_central).map(item => item.id)),
        validationKeys: pendenciasAtivas.map(item => [item.ordem_id, item.item_id, item.defeito_id, JSON.stringify(item.contexto_chave ?? {})].join('|')),
      })
      if (await obterDonoDaTentativa() !== userId) throw new Error('Sessão alterada. Entre novamente.')
      await assertNoProtectedDraft(repository, userId)
      if (readChecklistAttempt(window.sessionStorage, userId)) throw new Error('Confirme o envio anterior antes de retomar.')
      const current = await repository.get(userId, draft.id)
      if (!current || current.revision !== draft.revision) throw new Error('Rascunho alterado. Tente novamente.')
      setDuplicateDrafts([])
      setWizard({ draft, veiculoId: snapshot.vehicleId, motoristaId: snapshot.driverId, tipo: snapshot.nature,
        checklistPerfilId: result.perfil.id, perfilCodigo: result.perfil.codigo, perfilNome: result.perfil.nome,
        layoutMobile: result.perfil.layout_mobile, contextoId: result.contexto.contexto_id, contextoNome: result.contexto.contexto_nome,
        km: snapshot.km, kmOrigem: snapshot.kmOrigin, kmLeituraId: snapshot.kmReadingId, kmJustificativa: snapshot.kmReason,
        templateVersionId: result.template_version_id, categorias, pendenciasAtivas,
        veiculoResumo: { placa: vehicle.placa, codigo_frota: vehicle.codigo_frota, tipo: vehicle.tipo },
        motoristaResumo: driver ? { nome: driver.nome, matricula: driver.matricula } : null, dataHoraInicio: snapshot.startedAt })
    } catch (error) {
      toastError(error instanceof Error ? error.message : 'Não foi possível retomar. Rascunho preservado.')
    } finally { starting.current = false; setCarregando(false) }
  }

  async function iniciar() {
    if (starting.current) return

    if (
      !veiculoId ||
      !km
    ) {

      toastError(
        'Selecione o veículo e aguarde o KM automático ou informe a exceção manual.'
      )

      return
    }


    if (kmOrigem === 'manual' && (kmJustificativa.trim().length < 10 || kmJustificativa.length > 300)) {
      toastError('Informe uma justificativa de 10 a 300 caracteres para usar o KM manual.')
      return
    }

    if (
      !configuracao
    ) {

      toastError(
        'A configuração do checklist deste veículo ainda não foi carregada.'
      )

      return
    }


    if (
      !contextoId
    ) {

      toastError(
        'Selecione o contexto da inspeção.'
      )

      return
    }


    starting.current = true
    setCarregando(true)

    try {
      if (await obterDonoDaTentativa() !== userId) throw new Error('Sessão alterada. Entre novamente.')
      const repository = getBrowserChecklistDraftRepository()
      await assertNoProtectedDraft(repository, userId)
      if (readChecklistAttempt(window.sessionStorage, userId)) throw new Error('Confirme o envio anterior antes de iniciar.')

      /*
       * Segunda leitura:
       *
       * agora com a natureza e o contexto efetivamente
       * escolhidos pelo operador.
       *
       * O backend valida se ambos pertencem ao perfil.
       */
      const resultado =
        await dadosParaIniciarChecklist(
          veiculoId,
          natureza,
          contextoId
        )


      const motoristaSelecionado =
        motoristas.find(
          (
            motorista
          ) =>
            motorista.id ===
            motoristaId
        ) ??
        null


      const veiculo =
        veiculos.find(
          (
            item
          ) =>
            item.id ===
            veiculoId
        ) ??
        resultado.veiculo


      if (resultado.perfil.codigo !== authorizedProfileCode || await obterDonoDaTentativa() !== userId) throw new Error('Sessão ou perfil alterado.')
      const categorias = resultado.categorias as Categoria[]
      if (!categorias.length) throw new Error('Checklist sem categorias disponíveis.')
      const startedAt = new Date().toISOString()
      const header: MobileDraftHeader = { vehicleId: veiculoId, driverId: motoristaId, profileId: resultado.perfil.id,
        profileCode: resultado.perfil.codigo, contextId: resultado.contexto.contexto_id, templateVersionId: resultado.template_version_id,
        nature: resultado.natureza as NaturezaChecklist, km: Number(km), kmOrigin: kmOrigem, kmReadingId: kmLeituraId,
        kmReason: kmOrigem === 'manual' ? kmJustificativa.trim() : '', startedAt }
      const start = await repository.startMobileDraft({ userId, id: crypto.randomUUID(), payload: initialMobileDraft(header,
        categorias.flatMap(category => category.checklist_items.filter(item => !item.documento_central).map(item => item.id))) })
      if (start.kind === 'existing') {
        setDuplicateDrafts(start.drafts)
        return
      }
      const draft = start.draft
      setWizard({
        draft,
        veiculoId,

        motoristaId,

        tipo:
          resultado.natureza as
            NaturezaChecklist,

        checklistPerfilId:
          resultado.perfil.id,

        perfilCodigo:
          resultado.perfil.codigo,

        perfilNome:
          resultado.perfil.nome,

        layoutMobile:
          resultado
            .perfil
            .layout_mobile,

        contextoId:
          resultado
            .contexto
            .contexto_id,

        contextoNome:
          resultado
            .contexto
            .contexto_nome,

        km:
          Number(km),

        kmOrigem,
        kmLeituraId,
        kmJustificativa: kmOrigem === 'manual' ? kmJustificativa.trim() : '',

        templateVersionId:
          resultado
            .template_version_id,

        categorias:
          resultado
            .categorias as
            Categoria[],

        pendenciasAtivas:
          (
            resultado
              .pendencias_ativas ??
            []
          ) as
            PendenciaAtivaChecklist[],

        veiculoResumo: {

          placa:
            veiculo.placa,

          codigo_frota:
            'codigo_frota' in
              veiculo
              ? veiculo
                  .codigo_frota
              : null,

          tipo:
            veiculo.tipo,
        },

        motoristaResumo:
          motoristaSelecionado
            ? {

                nome:
                  motoristaSelecionado
                    .nome,

                matricula:
                  motoristaSelecionado
                    .matricula,
              }
            : null,

        dataHoraInicio: startedAt,
      })
    }
    catch (
      err
    ) {

      toastError(
        err instanceof Error
          ? err.message
          : 'Erro ao iniciar checklist.'
      )
    }
    finally {

      starting.current = false
      setCarregando(false)
    }
  }


  if (wizard) {

    return (
      <MobileDraftPhotoScope key={wizard.draft.id} userId={wizard.draft.userId} draftId={wizard.draft.id}>
        <MobileChecklistWizard
          {...wizard}
          onVoltar={() => setWizard(null)}
        />
      </MobileDraftPhotoScope>
    )
  }


  if (resumeId) return (
    <section className="space-y-3 p-4">
      <p className="text-sm text-ink-muted">O acesso e a configuração do checklist serão conferidos antes de recuperar o preenchimento.</p>
      <button type="button" disabled={carregando} className="min-h-11 rounded-md bg-navy-800 px-4 text-white" onClick={() => void retomar(resumeId)}>{carregando ? 'Verificando…' : 'Retomar preenchimento'}</button>
    </section>
  )

  if (duplicateDrafts.length) return (
    <section className="space-y-3 p-4" aria-label="Checklist já iniciado">
      <h2 className="text-lg font-semibold text-ink">Já existe um checklist em andamento</h2>
      <p className="text-sm text-ink-muted">Continue o preenchimento original. As respostas, o motorista e as fotos existentes serão preservados.</p>
      {duplicateDrafts.map(draft => (
        <div key={draft.id} className="space-y-2 rounded-[8px] border border-line bg-white p-3">
          <p className="text-sm font-semibold text-ink">{veiculos.find(vehicle => vehicle.id === draft.payload.vehicleId)?.placa}</p>
          <p className="text-xs text-ink-muted">Última alteração: {new Date(draft.updatedAt).toLocaleString('pt-BR')}</p>
          <button type="button" disabled={carregando} className="min-h-11 rounded-md bg-navy-800 px-3 text-sm font-semibold text-white" onClick={() => void retomar(draft.id)}>{carregando ? 'Verificando…' : 'Continuar checklist'}</button>
        </div>
      ))}
      <p className="text-xs text-ink-muted">Para iniciar do zero, descarte o rascunho pela lista, após confirmar que não precisa mais dele.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={carregando} className="min-h-11 rounded-md border border-line px-3 text-sm" onClick={() => setDuplicateDrafts([])}>Voltar à seleção</button>
        {!carregando && <Link href="/mobile/checklists" className="inline-flex min-h-11 items-center rounded-md border border-line px-3 text-sm">Ver rascunhos</Link>}
      </div>
    </section>
  )

  return (
    <div
      className="
        flex-1
        space-y-4
        bg-surface-muted
        px-4 py-4
        pb-8
      "
    >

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

          <p
            className="
              text-[10px]
              font-semibold
              uppercase
              tracking-[0.08em]
              text-ink-faint
            "
          >
            Etapa 1
          </p>


          <h2
            className="
              mt-1
              text-sm
              font-semibold
              text-ink
            "
          >
            Selecionar veículo
          </h2>


          <p
            className="
              mt-0.5
              text-xs
              text-ink-muted
            "
          >
            Busque pela placa ou pelo número de frota.
          </p>

        </div>


        <div className="p-3">

          <label
            htmlFor="busca-veiculo-mobile"
            className="
              sr-only
            "
          >
            Buscar veículo
          </label>


          <div
            className="
              flex min-h-touch
              items-center
              gap-2.5
              rounded-[8px]
              border border-line-strong
              bg-white
              px-3
              focus-within:border-navy-700
              focus-within:ring-2
              focus-within:ring-navy-700/10
            "
          >

            <Search
              className="
                h-4 w-4
                shrink-0
                text-ink-faint
              "
              strokeWidth={1.75}
            />


            <input
              id="busca-veiculo-mobile"
              value={
                busca
              }
              onChange={
                (
                  event
                ) =>
                  setBusca(
                    event
                      .target
                      .value
                  )
              }
              placeholder="Placa ou frota"
              className="
                min-w-0
                flex-1
                bg-transparent
                text-base
                font-medium
                text-ink
                outline-none
                placeholder:text-ink-faint
              "
            />

          </div>


          <div
            className="
              mt-3
              max-h-[330px]
              divide-y
              divide-line-soft
              overflow-y-auto
              rounded-[8px]
              border border-line
            "
          >

            {
              veiculosFiltrados
                .length ===
              0
                ? (
                    <div
                      className="
                        px-4 py-10
                        text-center
                        text-sm
                        text-ink-muted
                      "
                    >
                      Nenhum veículo encontrado.
                    </div>
                  )
                : (
                    veiculosFiltrados.map(
                      (
                        veiculo
                      ) => {

                        const selecionado =
                          veiculo.id ===
                          veiculoId


                        const Icon =
                          veiculo.tipo ===
                            'carro_passeio'
                            ? Car
                            : Truck


                        return (
                          <button
                            key={
                              veiculo.id
                            }
                            type="button"
                            onClick={() =>
                              selecionarVeiculo(
                                veiculo.id
                              )
                            }
                            className={`
                              flex min-h-[66px]
                              w-full
                              items-center
                              gap-3
                              px-3 py-2.5
                              text-left
                              transition-colors
                              ${
                                selecionado
                                  ? 'bg-navy-50'
                                  : 'bg-white active:bg-surface-subtle'
                              }
                            `}
                          >

                            <div
                              className={`
                                grid h-9 w-9
                                shrink-0
                                place-items-center
                                rounded-[7px]
                                ${
                                  selecionado
                                    ? 'bg-white text-navy-700'
                                    : 'bg-surface-muted text-ink-muted'
                                }
                              `}
                            >

                              <Icon
                                className="h-4 w-4"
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
                                  tabular
                                  text-sm
                                  font-semibold
                                  tracking-[0.02em]
                                  text-ink
                                "
                              >
                                {veiculo.placa}
                              </p>


                              <p
                                className="
                                  mt-0.5
                                  truncate
                                  text-[10px]
                                  text-ink-muted
                                "
                              >
                                {
                                  TIPO_VEICULO_LABEL[
                                    veiculo.tipo as
                                      keyof typeof TIPO_VEICULO_LABEL
                                  ] ??
                                  veiculo.tipo
                                }

                                {
                                  veiculo.codigo_frota &&
                                  (
                                    ` · Frota ${veiculo.codigo_frota}`
                                  )
                                }
                              </p>

                            </div>


                            {
                              veiculo
                                .bloqueado_checklist
                                ? (
                                    <div
                                      className="
                                        flex shrink-0
                                        items-center
                                        gap-1
                                        text-[10px]
                                        font-semibold
                                        text-state-danger
                                      "
                                    >

                                      <ShieldAlert
                                        className="h-3.5 w-3.5"
                                        strokeWidth={1.75}
                                      />

                                      Bloqueado

                                    </div>
                                  )

                                : !veiculo
                                    .checklist_base_concluido
                                  ? (
                                      <span
                                        className="
                                          shrink-0
                                          text-[10px]
                                          font-semibold
                                          text-state-warn
                                        "
                                      >
                                        Sem base
                                      </span>
                                    )

                                  : selecionado
                                    ? (
                                        <Check
                                          className="
                                            h-4 w-4
                                            shrink-0
                                            text-navy-700
                                          "
                                          strokeWidth={2}
                                        />
                                      )

                                    : null
                            }

                          </button>
                        )
                      }
                    )
                  )
            }

          </div>

        </div>

      </section>


      {
        veiculoSelecionado &&
        (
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

              <p
                className="
                  text-[10px]
                  font-semibold
                  uppercase
                  tracking-[0.08em]
                  text-ink-faint
                "
              >
                Etapa 2
              </p>


              <h2
                className="
                  mt-1
                  text-sm
                  font-semibold
                  text-ink
                "
              >
                Confirmar dados
              </h2>

            </div>


            {
              veiculoSelecionado
                .bloqueado_checklist &&
              (
                <div
                  className="
                    flex items-start
                    gap-2.5
                    border-b
                    border-state-danger/15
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
                    strokeWidth={1.75}
                  />


                  <div>

                    <p
                      className="
                        text-xs
                        font-semibold
                        text-state-danger
                      "
                    >
                      Pendência operacional ativa
                    </p>


                    <p
                      className="
                        mt-0.5
                        text-xs
                        leading-relaxed
                        text-state-danger/80
                      "
                    >
                      {
                        veiculoSelecionado
                          .bloqueio_motivo ||
                        'Existe uma ocorrência bloqueante em tratamento.'
                      }
                    </p>

                  </div>

                </div>
              )
            }


            <div
              className="
                space-y-4
                p-4
              "
            >

                            <div
                className="
                  rounded-[8px]
                  border border-line
                  bg-surface-muted
                  px-3 py-3
                "
              >

                <p
                  className="
                    text-[10px]
                    font-semibold
                    uppercase
                    tracking-[0.08em]
                    text-ink-faint
                  "
                >
                  Perfil de checklist
                </p>


                {
                  carregandoConfiguracao
                    ? (
                        <div
                          className="
                            mt-2 flex
                            items-center gap-2
                            text-xs
                            text-ink-muted
                          "
                        >

                          <Loader2
                            className="
                              h-3.5 w-3.5
                              animate-spin
                            "
                          />

                          Carregando configuração...

                        </div>
                      )

                    : configuracao
                      ? (
                          <>

                            <p
                              className="
                                mt-1
                                text-sm
                                font-semibold
                                text-ink
                              "
                            >
                              {
                                configuracao
                                  .perfil
                                  .nome
                              }
                            </p>

                            <p
                              className="
                                mt-0.5
                                text-[10px]
                                text-ink-muted
                              "
                            >
                              Periodicidade padrão: {
                                configuracao
                                  .perfil
                                  .intervalo_dias
                              } dias
                            </p>

                          </>
                        )

                      : (
                          <p
                            className="
                              mt-1
                              text-xs
                              text-ink-muted
                            "
                          >
                            Selecione um veículo para carregar o perfil.
                          </p>
                        )
                }

              </div>


              {
                configuracao &&
                (
                  <>

                    <label className="block">

                      <span
                        className="
                          mb-1.5
                          flex items-center
                          gap-1.5
                          text-xs
                          font-semibold
                          text-ink-secondary
                        "
                      >

                        <ClipboardList
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                        />

                        Natureza da inspeção

                      </span>


                      <select
                        value={
                          natureza
                        }
                        onChange={
                          (
                            event
                          ) =>
                            alterarNatureza(
                              event
                                .target
                                .value as
                                NaturezaChecklist
                            )
                        }
                        className="
                          min-h-touch
                          w-full
                          rounded-[8px]
                          border
                          border-line-strong
                          bg-white
                          px-3
                          text-base
                          font-medium
                          text-ink
                          outline-none
                          focus:border-navy-700
                          focus:ring-2
                          focus:ring-navy-700/10
                        "
                      >

                        {
                          naturezasDisponiveis
                            .map(
                              (
                                item
                              ) => (

                                <option
                                  key={
                                    item
                                  }
                                  value={
                                    item
                                  }
                                >

                                  {
                                    item ===
                                      'inicial'
                                      ? 'Inicial'

                                      : item ===
                                          'periodico'
                                        ? 'Periódica'

                                        : 'Operacional'
                                  }

                                </option>
                              )
                            )
                        }

                      </select>

                    </label>


                    <label className="block">

                      <span
                        className="
                          mb-1.5
                          flex items-center
                          gap-1.5
                          text-xs
                          font-semibold
                          text-ink-secondary
                        "
                      >

                        <ClipboardList
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                        />

                        Contexto

                      </span>


                      <select
                        value={
                          contextoId
                        }
                        onChange={
                          (
                            event
                          ) =>
                            setContextoId(
                              event
                                .target
                                .value
                            )
                        }
                        className="
                          min-h-touch
                          w-full
                          rounded-[8px]
                          border
                          border-line-strong
                          bg-white
                          px-3
                          text-base
                          font-medium
                          text-ink
                          outline-none
                          focus:border-navy-700
                          focus:ring-2
                          focus:ring-navy-700/10
                        "
                      >

                        {
                          contextosDaNatureza
                            .map(
                              (
                                contexto
                              ) => (

                                <option
                                  key={
                                    contexto
                                      .contexto_id
                                  }
                                  value={
                                    contexto
                                      .contexto_id
                                  }
                                >

                                  {
                                    contexto
                                      .contexto_nome
                                  }

                                </option>
                              )
                            )
                        }

                      </select>

                    </label>

                  </>
                )
              }


              <MobileDriverPicker
                drivers={motoristas}
                value={motoristaId}
                onChange={setMotoristaId}
              />


              {kmOrigem === 'nao_aplica' ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                  Carreta P4 não possui hodômetro próprio. KM não se aplica a este checklist.
                </div>
              ) : <label className="block">

                <span
                  className="
                    mb-1.5
                    flex items-center
                    gap-1.5
                    text-xs
                    font-semibold
                    text-ink-secondary
                  "
                >

                  <Gauge
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                  />

                  {kmOrigem === 'questar' ? 'KM automático — Questar' : 'KM manual — exceção'}

                </span>


                <input
                  value={
                    km
                  }
                  onChange={
                    (event) => {
                      if (kmOrigem === 'manual') setKm(event.target.value)
                    }
                  }
                  readOnly={kmOrigem === 'questar'}
                  aria-readonly={kmOrigem === 'questar'}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="Ex.: 152340"
                  className="
                    tabular
                    min-h-action
                    w-full
                    rounded-[8px]
                    border
                    border-line-strong
                    bg-white
                    px-3
                    text-lg
                    font-semibold
                    text-ink
                    outline-none
                    placeholder:text-ink-faint
                    focus:border-navy-700
                    focus:ring-2
                    focus:ring-navy-700/10
                  "
                />

                {kmOrigem === 'questar' ? (
                  <p className="mt-2 text-xs text-slate-600">
                    Leitura validada pela Questar em {kmCapturadoEm ? new Date(kmCapturadoEm).toLocaleString('pt-BR') : 'data não disponível'}.
                    Na finalização, o sistema conferirá se há leitura mais recente antes de registrar o KM.
                  </p>
                ) : (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-semibold text-amber-900">Telemetria indisponível ou desatualizada</p>
                    <p className="mt-1 text-xs text-amber-900">Use o KM do painel apenas como exceção justificada. Não será apresentado como leitura automática.</p>
                    <label className="mt-3 block text-xs font-semibold text-amber-900" htmlFor="km-justificativa">Motivo da exceção *</label>
                    <textarea id="km-justificativa" value={kmJustificativa}
                      onChange={(event) => setKmJustificativa(event.target.value)}
                      maxLength={300} rows={2} placeholder="Ex.: sem sinal da Questar no veículo; KM lido no painel"
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white p-2 text-sm text-slate-900" />
                  </div>
                )}
              </label>}


              <button
                type="button"
                onClick={
                  iniciar
                }
                disabled={
                  carregando ||
                  carregandoConfiguracao ||
                  !km ||
                  !configuracao ||
                  !contextoId
                }
                className="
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
                  disabled:cursor-not-allowed
                  disabled:bg-line-strong
                  disabled:text-ink-muted
                "
              >

                {
                  carregando
                    ? (
                        <Loader2
                          className="
                            h-4 w-4
                            animate-spin
                          "
                        />
                      )
                    : (
                        <ArrowRight
                          className="h-4 w-4"
                          strokeWidth={1.75}
                        />
                      )
                }


                {
                  carregando
                    ? 'Carregando checklist...'
                    : 'Começar preenchimento'
                }

              </button>

            </div>

          </section>
        )
      }

    </div>
  )
}
