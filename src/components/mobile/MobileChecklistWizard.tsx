'use client'

import { useDraftPhotoScope } from './MobileDraftPhotoScope'
import { semFotosDaTentativa } from '@/lib/checklist-finalization-result'
import { getBrowserChecklistDraftRepository } from '@/lib/checklist-drafts/indexed-db'
import { createMobileDraftSession } from '@/lib/checklist-drafts/mobile-session'
import { submitProtectedMobileDraft } from '@/lib/checklist-drafts/mobile-reconcile'
import { decodeMobileDraftSnapshot, encodeMobileDraftSnapshot, restoreMobileWizardState } from '@/lib/checklist-drafts/mobile-snapshot'
import type { ChecklistDraft } from '@/lib/checklist-drafts/repository'
import { obterDonoDaTentativa } from '@/lib/enviar-checklist-online'
import {
  buildChecklistReview,
  formatChecklistOdometer,
} from '@/lib/checklist-review'
import {
  useCallback,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Loader2,
  Truck,
  UserRound,
} from 'lucide-react'

import {
  type PendenciaAtivaChecklist,
  type RespostaItemInput,
} from '@/lib/actions/checklists'

import {
  useToast,
} from '@/components/ui/Toast'

import {
  MobileChecklistItem,
} from './MobileChecklistItem'

import {
  MobileChecklistProfileIntro,
} from './MobileChecklistProfileIntro'

import {
  MobileChecklistReview,
} from './MobileChecklistReview'

import type {
  RespostaEmEdicao,
} from '@/components/checklists/ItemLinha'


import {
  listarFotosBasePerfil,
  type FotoBaseSlot,
} from '@/lib/actions/checklist-base'

import {
  MobileChecklistBasePhotos,
} from './MobileChecklistBasePhotos'
import type {
  FotoUploadResult,
} from '@/lib/storage'

import {
  ChecklistAvariasVisual,
} from '@/components/checklists/ChecklistAvariasVisual'

import {
  perfilPossuiMapaAvarias,
  prepararAvariasPayload,
  type AvariasVisuaisPayload,
} from '@/lib/checklist-avarias'
type Item = {
  documento_central?:
    import(
      '@/types/checklist-documentos'
    ).DocumentoChecklistCentral |
    null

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

  foto_politica?: {
    exige_na_natureza:
      boolean

    exige_se_nao_ok:
      boolean
  }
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


interface Props {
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

  onVoltar:
    () => void
}


export function MobileChecklistWizard({
  draft,

  veiculoId,
  motoristaId,
  tipo,
  km,
  kmOrigem,
  kmLeituraId,
  kmJustificativa,
  templateVersionId,
  checklistPerfilId,
  perfilCodigo,
  perfilNome,
  layoutMobile,
  contextoId,
  contextoNome,
  categorias,
  pendenciasAtivas,
  veiculoResumo,
  motoristaResumo,
  dataHoraInicio,
  onVoltar,

}: Props) {

  const router =
    useRouter()


  const {
    success,
    error:
      toastError,
  } =
    useToast()


  const [restored] = useState(() => restoreMobileWizardState(decodeMobileDraftSnapshot(draft.payload)))
  const [draftSession] = useState(() => createMobileDraftSession(() => getBrowserChecklistDraftRepository(), draft))
  const [draftError, setDraftError] = useState('')
  const [envioPendente, setEnvioPendente] = useState(false)
  const sendingRef = useRef(false)

  const [
    categoriaAtualIndex,
    setCategoriaAtualIndex,
  ] =
    useState(restored.categoryIndex)


  const [
    finalizando,
    setFinalizando,
  ] =
    useState(false)


  const [
    revisando,
    setRevisando,
  ] =
    useState(restored.reviewing)


  const [
    observacoesGerais,
    setObservacoesGerais,
  ] =
    useState(restored.observations)


  const [
    avariasVisuais,
    setAvariasVisuais,
  ] =
    useState(() => restored.damage)


  const usaMapaAvarias =
    perfilPossuiMapaAvarias(
      perfilCodigo
    )


    /*
   * P5.6-B
   *
   * A marcacao "aparenta corrigida" fica local ate o
   * checklist ser finalizado.
   */
  const [
    validacoesSelecionadas,
    setValidacoesSelecionadas,
  ] =
    useState<
      Set<string>
    >(
      () => new Set(restored.selectedValidations)
    )


  function chavePendencia(
    pendencia:
      PendenciaAtivaChecklist
  ) {

    return [
      pendencia.ordem_id,
      pendencia.item_id,
      pendencia.defeito_id,
      JSON.stringify(
        pendencia.contexto_chave ??
        {}
      ),
    ].join('|')
  }


  function alternarValidacaoPendencia(
    pendencia:
      PendenciaAtivaChecklist
  ) {

    const chave =
      chavePendencia(
        pendencia
      )


    setValidacoesSelecionadas(
      (
        anterior
      ) => {

        const proximo =
          new Set(
            anterior
          )


        if (
          proximo.has(
            chave
          )
        ) {

          proximo.delete(
            chave
          )
        }
        else {

          proximo.add(
            chave
          )
        }


        return proximo
      }
    )
  }

const [
    sessaoId,
  ] =
    useState(
      () => draft.id
    )

  // ==========================================================
  // P5.6-D4-B
  // REFERENCIA VISUAL DO CHECKLIST INICIAL
  // ==========================================================

  const [
    fotosBaseSlots,
    setFotosBaseSlots,
  ] =
    useState<
      FotoBaseSlot[]
    >(
      []
    )


  const [
    fotosBase,
    setFotosBase,
  ] =
    useState<
      Record<
        string,
        FotoUploadResult[]
      >
    >(
      restored.basePhotos
    )


  const [
    carregandoFotosBase,
    setCarregandoFotosBase,
  ] =
    useState(
      tipo === 'inicial'
    )


  const [
    etapaFotosBaseConcluida,
    setEtapaFotosBaseConcluida,
  ] =
    useState(
      restored.basePhotosCompleted
    )


  useEffect(
    () => {

      let ativo =
        true


      async function carregarFotosBase() {

        if (
          tipo !==
            'inicial'
        ) {

          if (ativo) {

            setFotosBaseSlots(
              []
            )

            setCarregandoFotosBase(
              false
            )

            setEtapaFotosBaseConcluida(
              true
            )
          }

          return
        }


        try {

          setCarregandoFotosBase(
            true
          )


          const slots =
            await listarFotosBasePerfil(
              checklistPerfilId
            )


          if (!ativo) {
            return
          }


          const obrigatorios =
            slots.filter(
              (slot) =>
                slot.obrigatoria
            )


          if (
            obrigatorios.length !==
              10
          ) {

            throw new Error(
              `O perfil possui ${obrigatorios.length} fotos-base obrigatórias. O esperado é 10.`
            )
          }


          setFotosBaseSlots(
            slots
          )

        }
        catch (erro) {

          if (!ativo) {
            return
          }


          toastError(
            erro instanceof Error
              ? erro.message
              : 'Erro ao carregar fotos-base.'
          )

        }
        finally {

          if (ativo) {

            setCarregandoFotosBase(
              false
            )
          }
        }
      }


      void carregarFotosBase()


      return () => {

        ativo =
          false
      }

    },
    [
      tipo,
      checklistPerfilId,
      toastError,
    ]
  )


  function alterarFotoBase(
    slotId: string,
    novasFotos: FotoUploadResult[]
  ) {

    setFotosBase(
      (atual) => ({
        ...atual,

        [slotId]:
          novasFotos,
      })
    )
  }



  const [
    respostas,
    setRespostas,
  ] =
    useState<
      Map<
        string,
        RespostaEmEdicao
      >
    >(
      () => {
        return new Map(restored.answers)
      }
    )


  const captureDraft = useCallback(() => encodeMobileDraftSnapshot({ vehicleId: veiculoId, driverId: motoristaId,
    profileId: checklistPerfilId, profileCode: perfilCodigo, contextId: contextoId, templateVersionId, nature: tipo,
    km, kmOrigin: kmOrigem, kmReadingId: kmLeituraId, kmReason: kmJustificativa, startedAt: dataHoraInicio }, {
    categoryIndex: categoriaAtualIndex, reviewing: revisando, basePhotosCompleted: etapaFotosBaseConcluida,
    observations: observacoesGerais, answers: respostas, selectedValidations: validacoesSelecionadas, basePhotos: fotosBase, damage: avariasVisuais,
  }), [veiculoId, motoristaId, checklistPerfilId, perfilCodigo, contextoId, templateVersionId, tipo, km, kmOrigem, kmLeituraId, kmJustificativa, dataHoraInicio,
    categoriaAtualIndex, revisando, etapaFotosBaseConcluida, observacoesGerais, respostas, validacoesSelecionadas, fotosBase, avariasVisuais])

  const photoScope = useDraftPhotoScope()
  const refreshPhotos = photoScope?.refresh
  const registerPhotoFlush = photoScope?.registerFlush
  const persistirRascunho = useCallback(async () => {
    await draftSession.saveEditing(captureDraft())
    await refreshPhotos?.()
  }, [draftSession, captureDraft, refreshPhotos])

  useLayoutEffect(() => registerPhotoFlush?.(persistirRascunho), [registerPhotoFlush, persistirRascunho])

  const salvarRascunho = useCallback(async () => {
    try {
      await persistirRascunho()
      setDraftError('')
      return true
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : 'Armazenamento indisponível.')
      return false
    }
  }, [persistirRascunho])

  useEffect(() => {
    if (envioPendente || finalizando) return
    let ativo = true
    // Persistência externa: o feedback é atualizado após a resposta.
    void persistirRascunho().then(
      () => { if (ativo) setDraftError('') },
      (error: unknown) => {
        if (ativo) setDraftError(error instanceof Error ? error.message : 'Armazenamento indisponível.')
      },
    )
    return () => { ativo = false }
  }, [persistirRascunho, envioPendente, finalizando])

  async function voltarComRascunho() {
    if (photoScope?.busy) { toastError('Aguarde a gravação da foto no dispositivo.'); return }
    if (!sendingRef.current && await salvarRascunho()) onVoltar()
  }

  const pastaStorage =
    `${veiculoId}/${tipo}-mobile-${sessaoId}`


  const categoriaAtual =
    categorias[
      categoriaAtualIndex
    ]


  const totalCategorias =
    categorias.length


  const totalItens =
    categorias.reduce(
      (
        total,
        categoria
      ) =>
        total +
        categoria
          .checklist_items
          .length,
      0
    )


  const respostasArray =
    Array.from(
      respostas.values()
    )


  const totalDocumentosAutomaticos =
    categorias.reduce(
      (
        total,
        categoria
      ) =>
        total +
        categoria
          .checklist_items
          .filter(
            (
              item
            ) =>
              Boolean(
                item.documento_central
              )
          )
          .length,
      0
    )

  const totalRespondidos =
    respostasArray.filter(
      (
        resposta
      ) =>
        resposta.resposta !==
        null
    ).length + totalDocumentosAutomaticos


  const totalNaoConformes =
    respostasArray.filter(
      (
        resposta
      ) =>
        resposta.resposta ===
        'nao_ok'
    ).length


  const totalOk =
    respostasArray.filter(
      (
        resposta
      ) =>
        resposta.resposta ===
        'ok'
    ).length


  const resumoRevisao =
    useMemo(
      () =>
        buildChecklistReview(
          categorias,
          respostas,
          Object.values(
            fotosBase
          ).reduce(
            (
              total,
              fotos
            ) =>
              total +
              fotos.length,
            0
          ) +
          avariasVisuais.avarias.reduce(
            (
              total,
              avaria
            ) =>
              total +
              avaria.fotos.length,
            0
          )
        ),
      [
        categorias,
        respostas,
        fotosBase,
        avariasVisuais,
      ]
    )


  const progresso =
    totalItens
      ? Math.round(
          (
            totalRespondidos /
            totalItens
          ) *
          100
        )
      : 0


  const dataHoraFormatada =
    new Intl.DateTimeFormat(
      'pt-BR',
      {
        dateStyle:
          'short',

        timeStyle:
          'short',
      }
    ).format(
      new Date(
        dataHoraInicio
      )
    )


  const tipoLabel:
  Record<
    NaturezaChecklist,
    string
  > = {

    inicial:
      'Inicial',

    periodico:
      'Periódica',

    operacional:
      'Operacional',
  }


  function atualizarResposta(
    itemId:
      string,
    valor:
      RespostaEmEdicao
  ) {

    setRespostas(
      (
        anterior
      ) =>
        new Map(
          anterior
        ).set(
          itemId,
          valor
        )
    )
  }


  function marcarCategoriaComoOk() {


    if (!categoriaAtual) {
      return
    }


    setRespostas(
      (
        anterior
      ) => {

        const novo =
          new Map(
            anterior
          )


        categoriaAtual
          .checklist_items
          .forEach(
            (
              item
            ) => {

              if (
                item.documento_central
              ) {
                return
              }
              const atual: RespostaEmEdicao =
                novo.get(
                  item.id
                ) ??
                {
                  resposta:
                    null,

                  observacao:
                    '',

                  fotos:
                    [],
                }


              if (
                !item
                  .foto_politica
                  ?.exige_na_natureza &&
                !item.item_critico && atual.resposta === null &&
                !atual.fotos.length && !atual.observacao && !atual.defeito_ids?.length && !atual.pneus?.length && !atual.detalhamento_incompleto
              ) {

                novo.set(
                  item.id,
                  {
                    ...atual,

                    resposta:
                      'ok',

                    defeito_ids:
                      [],

                    defeitos_obrigatorios:
                      false,
                  }
                )
              }
            }
          )


        return novo
      }
    )
  }


  const pendenciasCategoriaAtual =
    useMemo(
      () => {

        if (!categoriaAtual) {
          return []
        }


        return categoriaAtual
          .checklist_items
          .filter(
            (
              item
            ) => {

              if (
                item.documento_central
              ) {
                return false
              }
              const resposta =
                respostas.get(
                  item.id
                )


              if (
                !resposta?.resposta
              ) {

                return true
              }


              if (
                (
                    Boolean(
                      item
                        .foto_politica
                        ?.exige_na_natureza
                    ) ||
                    resposta.resposta ===
                      'nao_ok'
                  ) &&
                resposta.fotos
                  .length === 0
              ) {

                return true
              }


              if (
                resposta.resposta ===
                  'nao_ok' &&
                !resposta
                  .observacao
                  .trim()
              ) {

                return true
              }


              if (
                resposta.resposta ===
                  'nao_ok' &&
                resposta
                  .defeitos_obrigatorios &&
                (
                  resposta
                    .defeito_ids
                    ?.length ??
                  0
                ) === 0
              ) {

                return true
              }


              if (
                resposta.resposta ===
                  'nao_ok' &&
                resposta
                  .detalhamento_incompleto
              ) {

                return true
              }


              return false
            }
          )
      },
      [
        categoriaAtual,
        respostas,
      ]
    )


  const todasPendencias =
    useMemo(
      () => {

        const pendencias:
          string[] =
          []


        categorias.forEach(
          (
            categoria
          ) => {

            categoria
              .checklist_items
              .forEach(
                (
                  item
                ) => {

            if (
              item.documento_central
            ) {
              return
            }
                  const resposta =
                    respostas.get(
                      item.id
                    )


                  if (
                    !resposta?.resposta
                  ) {

                    pendencias.push(
                      `${categoria.nome}: ${item.nome}`
                    )

                    return
                  }


                  if (
                    (
                    Boolean(
                      item
                        .foto_politica
                        ?.exige_na_natureza
                    ) ||
                    resposta.resposta ===
                      'nao_ok'
                  ) &&
                    resposta.fotos
                      .length === 0
                  ) {

                    pendencias.push(
                      `${categoria.nome}: ${item.nome} — foto`
                    )
                  }


                  if (
                    resposta.resposta ===
                      'nao_ok' &&
                    !resposta
                      .observacao
                      .trim()
                  ) {

                    pendencias.push(
                      `${categoria.nome}: ${item.nome} — observação`
                    )
                  }


                  if (
                    resposta.resposta ===
                      'nao_ok' &&
                    resposta
                      .defeitos_obrigatorios &&
                    (
                      resposta
                        .defeito_ids
                        ?.length ??
                      0
                    ) === 0
                  ) {

                    pendencias.push(
                      `${categoria.nome}: ${item.nome} — problema`
                    )
                  }


                  if (
                    resposta.resposta ===
                      'nao_ok' &&
                    resposta
                      .detalhamento_incompleto
                  ) {

                    pendencias.push(
                      `${categoria.nome}: ${item.nome} — posição do pneu`
                    )
                  }
                }
              )
          }
        )


        return pendencias
      },
      [
        categorias,
        respostas,
      ]
    )


  function proximaCategoria() {

    if (
      pendenciasCategoriaAtual
        .length > 0
    ) {

      toastError(
        `Existem ${pendenciasCategoriaAtual.length} pendência(s) nessa etapa.`
      )

      return
    }


    setCategoriaAtualIndex(
      (
        indice
      ) =>
        Math.min(
          indice + 1,
          totalCategorias - 1
        )
    )


    window.scrollTo({
      top:
        0,

      behavior:
        'smooth',
    })
  }


  function categoriaAnterior() {

    if (
      categoriaAtualIndex ===
      0
    ) {

      void voltarComRascunho()

      return
    }


    setCategoriaAtualIndex(
      (
        indice
      ) =>
        Math.max(
          indice - 1,
          0
        )
    )


    window.scrollTo({
      top:
        0,

      behavior:
        'smooth',
    })
  }


  function requisitosDeEnvioAtendidos() {
    if (
      tipo === 'inicial'
    ) {

      const obrigatorios =
        fotosBaseSlots.filter(
          (slot) =>
            slot.obrigatoria
        )


      const faltantes =
        obrigatorios.filter(
          (slot) =>
            (
              fotosBase[slot.id] ??
              []
            ).length ===
              0
        )


      if (
        obrigatorios.length !==
          10
      ) {

        toastError(
          'O perfil não possui as 10 fotos-base configuradas corretamente.'
        )

        setEtapaFotosBaseConcluida(
          false
        )

        return false
      }


      if (
        faltantes.length >
          0
      ) {

        toastError(
          `Checklist inicial exige as 10 fotos-base. Faltam ${faltantes.length}.`
        )

        setEtapaFotosBaseConcluida(
          false
        )

        return false
      }
    }



    if (
      todasPendencias
        .length > 0
    ) {

      toastError(
        `Ainda existem ${todasPendencias.length} pendência(s). Revise antes de enviar.`
      )

      return false
    }


    if (usaMapaAvarias) {
      try {
        prepararAvariasPayload(
          avariasVisuais
        )
      }
      catch (erro) {
        toastError(
          erro instanceof Error
            ? erro.message
            : 'Revise o mapa visual de avarias.'
        )

        return false
      }
    }


    return true
  }


  function abrirRevisao() {
    if (!requisitosDeEnvioAtendidos()) {
      return
    }


    setRevisando(true)


    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }


  async function finalizar() {
    if (sendingRef.current || envioPendente) return
    if (photoScope && (!photoScope.ready || photoScope.busy || photoScope.photos.length > 0)) {
      toastError('Verifique as fotos locais antes de confirmar o checklist.')
      return
    }
    if (!requisitosDeEnvioAtendidos()) {
      setRevisando(false)
      return
    }


    let avariasPayload:
      AvariasVisuaisPayload |
      undefined


    if (
      usaMapaAvarias
    ) {
      try {
        avariasPayload =
          prepararAvariasPayload(
            avariasVisuais
          )
      }
      catch (erro) {
        toastError(
          erro instanceof Error
            ? erro.message
            : 'Revise o mapa visual de avarias.'
        )

        return
      }
    }

    sendingRef.current = true
    setFinalizando(true)

    try {
      if (await obterDonoDaTentativa() !== draft.userId) throw new Error('Sessão alterada. Entre novamente.')

      const respostasPayload:
        RespostaItemInput[] =
        Array.from(
          respostas.entries()
        ).map(
          (
            [
              item_id,
              resposta,
            ]
          ) => ({

            item_id,

            resposta:
              resposta.resposta,

            observacao:
              resposta.observacao ||
              undefined,

            fotos:
              resposta.fotos.length >
              0
                ? resposta.fotos
                : undefined,

            defeito_ids:
              resposta
                .defeito_ids
                ?.length
                ? resposta
                    .defeito_ids
                : undefined,

            pneus:
              resposta.pneus
                ?.length
                ? resposta.pneus.map(
                    (
                      pneu
                    ) => ({

                      lado:
                        pneu.lado,

                      eixo:
                        pneu.eixo
                          ? Number(
                              pneu.eixo
                            )
                          : null,

                      posicao:
                        pneu.posicao,

                      defeito_ids:
                        pneu
                          .defeito_ids,
                    })
                  )
                : undefined,
          })
        )


      const pending = await draftSession.begin(captureDraft(), {
          checklist_id: sessaoId,

          veiculo_id:
            veiculoId,

          motorista_id:
            motoristaId ||
            undefined,

          template_version_id:
            templateVersionId,

          checklist_perfil_id:
            checklistPerfilId,

          contexto_id:
            contextoId,

          tipo,

          km,
          km_origem: kmOrigem,
          km_leitura_id: kmLeituraId ?? undefined,
          km_justificativa: kmOrigem === 'manual' ? kmJustificativa : undefined,

          observacoes_gerais:
            observacoesGerais ||
            undefined,


          avarias_visuais:
            avariasPayload,
          fotos_base:
            tipo === 'inicial'
              ? fotosBaseSlots
                  .filter(
                    (slot) =>
                      slot.obrigatoria
                  )
                  .map(
                    (slot) => {

                      const foto =
                        (
                          fotosBase[
                            slot.id
                          ] ??
                          []
                        )[0]


                      if (!foto) {

                        throw new Error(
                          `Foto-base ausente: ${slot.nome}`
                        )
                      }


                      return {
                        slot_id:
                          slot.id,

                        storage_path:
                          foto.storage_path,

                        nome_original:
                          foto.nome_original,

                        tamanho_bytes:
                          foto.tamanho_bytes,

                        mime_type:
                          foto.mime_type,
                      }
                    }
                  )
              : undefined,
respostas:
            respostasPayload,

          pendencias_validacao:
            pendenciasAtivas

              .filter(
                (
                  pendencia
                ) =>
                  validacoesSelecionadas
                    .has(
                      chavePendencia(
                        pendencia
                      )
                    )
              )

              .map(
                (
                  pendencia
                ) => ({

                  ordem_id:
                    pendencia
                      .ordem_id,

                  item_id:
                    pendencia
                      .item_id,

                  defeito_id:
                    pendencia
                      .defeito_id,

                  contexto_chave:
                    pendencia
                      .contexto_chave,
                })
              ),

          })
      setEnvioPendente(true)
      const finalizacao = await submitProtectedMobileDraft(pending)

      if (!finalizacao.ok) {
        if (finalizacao.rolledBack) {
          await draftSession.rolledBack()
          setRevisando(false)
          setRespostas((atuais) => new Map(
            Array.from(atuais, ([id, resposta]) => [id, semFotosDaTentativa(resposta)]),
          ))
          setFotosBase({})
          setAvariasVisuais((estado) => ({
            ...estado,
            avarias: estado.avarias.map(semFotosDaTentativa),
          }))
          if (tipo === 'inicial') setEtapaFotosBaseConcluida(false)
          setEnvioPendente(false)
        }
        toastError(finalizacao.error)
        setFinalizando(false)
        return
      }


      try { await draftSession.confirmed() }
      catch { toastError('Checklist confirmado. O registro local protegido pode ser verificado novamente sem duplicar o envio.') }
      const resultado = finalizacao.data


      const validacoesComErro =
        (
          resultado
            .validacoesPendencias ??
          []
        )
          .filter(
            (
              item
            ) =>
              item.status ===
              'erro'
          )


      if (
        validacoesComErro
          .length >
        0
      ) {

        toastError(
          'Checklist salvo. Porém, uma ou mais solicitações de validação não puderam ser registradas.'
        )
      }
      else {

        success(
          'Checklist enviado e sincronizado com o painel.'
        )
      }


      router.push(
        `/mobile/checklists/finalizado/${resultado.checklistId}`
      )
    }
    catch (
      err
    ) {

      toastError(
        err instanceof Error
          ? err.message
          : 'Erro ao finalizar checklist.'
      )


      setFinalizando(false)
    } finally { sendingRef.current = false }
  }


  if (envioPendente && !finalizando) return (
    <section className="space-y-3 p-4">
      <h2 className="font-semibold text-ink">Envio protegido</h2>
      <p className="text-sm text-ink-muted">A confirmação ainda precisa ser verificada. O preenchimento e a identidade do envio foram preservados neste dispositivo.</p>
      <button type="button" className="min-h-11 rounded-md bg-navy-800 px-4 text-white" onClick={() => router.push('/mobile/checklists')}>Verificar envio nos rascunhos</button>
    </section>
  )
  if (draftError && !finalizando) return (
    <section className="space-y-3 p-4" role="alert">
      <h2 className="font-semibold text-state-danger">Não foi possível salvar o rascunho</h2>
      <p className="text-sm text-ink">{draftError} Mantenha esta tela aberta e tente novamente.</p>
      <button type="button" className="min-h-11 rounded-md bg-navy-800 px-4 text-white" onClick={() => void salvarRascunho()}>Tentar salvar novamente</button>
    </section>
  )

  // ==========================================================
  // CHECKLIST INICIAL COMECA PELAS 10 FOTOS-BASE
  // ==========================================================

  if (
    tipo === 'inicial' &&
    !etapaFotosBaseConcluida
  ) {

    return (

      <MobileChecklistBasePhotos
        veiculoId={
          veiculoId
        }

        placa={
          veiculoResumo
            .placa
        }

        sessaoId={
          sessaoId
        }

        slots={
          fotosBaseSlots
        }

        fotos={
          fotosBase
        }

        carregando={
          carregandoFotosBase
        }

        onChange={
          alterarFotoBase
        }

        onVoltar={
          voltarComRascunho
        }

        onContinuar={() =>
          setEtapaFotosBaseConcluida(
            true
          )
        }
      />
    )
  }

  if (revisando) {
    return (
      <MobileChecklistReview
        review={resumoRevisao}
        vehiclePlate={veiculoResumo.placa}
        profileName={perfilNome}
        contextName={contextoNome}
        odometerLabel={
          formatChecklistOdometer(
            km,
            kmOrigem
          )
        }
        generalNotes={observacoesGerais}
        sending={finalizando}
        onBack={() => setRevisando(false)}
        onConfirm={finalizar}
      />
    )
  }


  if (!categoriaAtual) {
    return null
  }


  const ehUltimaCategoria =
    categoriaAtualIndex ===
    totalCategorias - 1


  const itensCategoria =
    categoriaAtual
      .checklist_items


  const respondidosCategoria =
    itensCategoria.filter(
      (
        item
      ) =>
        item.documento_central ||
        respostas.get(
          item.id
        )?.resposta
    ).length


  return (
    <div
      className="
        flex min-h-[100dvh]
        flex-col
        bg-surface-muted
      "
    >

      <header
        className="
          sticky top-0
          z-30
          border-b border-line
          bg-white
          px-4
          pb-3
          pt-[max(10px,env(safe-area-inset-top))]
        "
      >

        <div
          className="
            flex min-h-11
            items-center
            gap-3
          "
        >

          <button
            type="button"
            aria-label="Voltar"
            onClick={
              categoriaAnterior
            }
            className="
              grid h-11 w-11
              shrink-0
              place-items-center
              rounded-[8px]
              border border-line
              text-ink-secondary
              active:bg-surface-muted
            "
          >

            <ChevronLeft
              className="h-5 w-5"
              strokeWidth={1.75}
            />

          </button>


          <div
            className="
              min-w-0
              flex-1
            "
          >

            <div
              className="
                flex items-center
                justify-between
                gap-3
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
                Etapa {
                  categoriaAtualIndex +
                  1
                } de {
                  totalCategorias
                }
              </p>


              <span
                className="
                  tabular
                  text-[10px]
                  font-semibold
                  text-ink-muted
                "
              >
                {progresso}%
              </span>

            </div>


            <h1
              className="
                mt-0.5
                truncate
                text-sm
                font-semibold
                text-ink
              "
            >
              {categoriaAtual.nome}
            </h1>

          </div>

        </div>


        <div
          className="
            mt-2
            h-1.5
            overflow-hidden
            rounded-full
            bg-line-soft
          "
        >

          <div
            className="
              h-full
              rounded-full
              bg-navy-700
              transition-[width]
              duration-300
            "
            style={{
              width:
                `${progresso}%`,
            }}
          />

        </div>

      </header>


      <main
        className="
          flex-1
          space-y-3
          px-3 py-3
          pb-28
        "
      >

        {/* ================================================
            P5.6-C - EXPERIENCIA POR PERFIL

            Mesmo motor.
            Template diferente.
            Experiencia contextual.
        ================================================= */}

        <MobileChecklistProfileIntro
          perfilCodigo={
            perfilCodigo
          }
          perfilNome={
            perfilNome
          }
          layoutMobile={
            layoutMobile
          }
          natureza={
            tipo
          }
          contextoNome={
            contextoNome
          }
          totalPendencias={
            pendenciasAtivas.length
          }
        />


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
              grid grid-cols-2
              divide-x divide-y
              divide-line-soft
            "
          >

            <div className="px-3 py-2.5">

              <div
                className="
                  flex items-center
                  gap-1.5
                  text-[10px]
                  text-ink-faint
                "
              >

                <Truck
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                />

                Veículo

              </div>


              <p
                className="
                  tabular
                  mt-1
                  text-sm
                  font-semibold
                  text-ink
                "
              >
                {
                  veiculoResumo
                    .placa
                }
              </p>


              <p
                className="
                  truncate
                  text-[10px]
                  text-ink-muted
                "
              >
                {
                  veiculoResumo
                    .codigo_frota
                    ? `Frota ${veiculoResumo.codigo_frota}`
                    : 'Sem número de frota'
                }
              </p>

            </div>


            <div className="px-3 py-2.5">

              <div
                className="
                  flex items-center
                  gap-1.5
                  text-[10px]
                  text-ink-faint
                "
              >

                <Gauge
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                />

                KM

              </div>


              <p
                className="
                  tabular
                  mt-1
                  text-sm
                  font-semibold
                  text-ink
                "
              >
                {
                  kmOrigem === 'nao_aplica' ? 'Não se aplica' : km.toLocaleString(
                    'pt-BR'
                  )
                }
              </p>


              <p
                className="
                  text-[10px]
                  text-ink-muted
                "
              >
                Atual
              </p>

            </div>


            <div className="px-3 py-2.5">

              <div
                className="
                  flex items-center
                  gap-1.5
                  text-[10px]
                  text-ink-faint
                "
              >

                <UserRound
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                />

                Motorista

              </div>


              <p
                className="
                  mt-1
                  truncate
                  text-xs
                  font-semibold
                  text-ink
                "
              >
                {
                  motoristaResumo
                    ?.nome ??
                  'Não informado'
                }
              </p>


              <p
                className="
                  truncate
                  text-[10px]
                  text-ink-muted
                "
              >
                {
                  motoristaResumo
                    ?.matricula
                    ? `Mat. ${motoristaResumo.matricula}`
                    : 'Sem vínculo'
                }
              </p>

            </div>


            <div className="px-3 py-2.5">

              <div
                className="
                  flex items-center
                  gap-1.5
                  text-[10px]
                  text-ink-faint
                "
              >

                <CalendarClock
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                />

                Início

              </div>


              <p
                className="
                  tabular
                  mt-1
                  text-xs
                  font-semibold
                  text-ink
                "
              >
                {dataHoraFormatada}
              </p>


              <p
                className="
                  text-[10px]
                  text-ink-muted
                "
              >
                {tipoLabel[tipo]} · {contextoNome}
              </p>

            </div>

          </div>

        </section>


        <section
          className="
            rounded-[9px]
            border border-navy-100
            bg-navy-50
            px-4 py-3
          "
        >

          <div
            className="
              flex items-start
              justify-between
              gap-3
            "
          >

            <div className="min-w-0">

              <h2
                className="
                  text-base
                  font-semibold
                  text-navy-900
                "
              >
                {categoriaAtual.nome}
              </h2>


              {
                categoriaAtual
                  .descricao &&
                (
                  <p
                    className="
                      mt-1
                      text-xs
                      leading-relaxed
                      text-navy-700
                    "
                  >
                    {
                      categoriaAtual
                        .descricao
                    }
                  </p>
                )
              }


              <p
                className="
                  tabular
                  mt-1
                  text-[10px]
                  font-medium
                  text-navy-700
                "
              >
                {
                  respondidosCategoria
                } de {
                  itensCategoria.length
                } respondidos
              </p>

            </div>


            <button
              type="button"
              onClick={
                marcarCategoriaComoOk
              }
              className="
                shrink-0
                rounded-[7px]
                border
                border-navy-100
                bg-white
                px-2.5 py-2
                text-[10px]
                font-semibold
                text-navy-700
                active:bg-navy-50
              "
            >
              OK nos simples
            </button>

          </div>

        </section>


        <div className="space-y-2.5">

          {
            itensCategoria.map(
              (
                item,
                index
              ) => (

                <MobileChecklistItem
                  key={
                    item.id
                  }
                  numero={
                    index + 1
                  }
                  total={
                    itensCategoria.length
                  }
                  item={
                    item
                  }
                  valor={
                    respostas.get(
                      item.id
                    ) ??
                    {
                      resposta:
                        null,

                      observacao:
                        '',

                      fotos:
                        [],
                    }
                  }
                  onChange={
                    (
                      valor
                    ) =>
                      atualizarResposta(
                        item.id,
                        valor
                      )
                  }
                  pastaStorage={
                    pastaStorage
                  }

                  pendencias={
                    pendenciasAtivas

                      .filter(
                        (
                          pendencia
                        ) =>
                          pendencia
                            .item_id ===
                          item.id
                      )

                      .map(
                        (
                          pendencia
                        ) => ({

                          ...pendencia,

                          validacaoSelecionada:
                            validacoesSelecionadas
                              .has(
                                chavePendencia(
                                  pendencia
                                )
                              ),
                        })
                      )
                  }

                  onAlternarValidacao={
                    alternarValidacaoPendencia
                  }
                />
              )
            )
          }

        </div>


        {
          ehUltimaCategoria &&
          usaMapaAvarias &&
          (
            <ChecklistAvariasVisual
              value={
                avariasVisuais
              }
              onChange={
                setAvariasVisuais
              }
              pastaStorage={
                `${pastaStorage}/avarias-visuais`
              }
            />
          )
        }

        {
          ehUltimaCategoria &&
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

                <h2
                  className="
                    text-sm
                    font-semibold
                    text-ink
                  "
                >
                  Resumo do checklist
                </h2>

              </div>


              <div
                className="
                  grid grid-cols-3
                  divide-x
                  divide-line-soft
                "
              >

                <div
                  className="
                    px-3 py-3
                    text-center
                  "
                >

                  <p
                    className="
                      tabular
                      text-lg
                      font-semibold
                      text-state-ok
                    "
                  >
                    {totalOk}
                  </p>

                  <p
                    className="
                      text-[10px]
                      text-ink-muted
                    "
                  >
                    OK
                  </p>

                </div>


                <div
                  className="
                    px-3 py-3
                    text-center
                  "
                >

                  <p
                    className="
                      tabular
                      text-lg
                      font-semibold
                      text-state-danger
                    "
                  >
                    {totalNaoConformes}
                  </p>

                  <p
                    className="
                      text-[10px]
                      text-ink-muted
                    "
                  >
                    Não conformes
                  </p>

                </div>


                <div
                  className="
                    px-3 py-3
                    text-center
                  "
                >

                  <p
                    className="
                      tabular
                      text-lg
                      font-semibold
                      text-ink
                    "
                  >
                    {
                      totalItens -
                      totalRespondidos
                    }
                  </p>

                  <p
                    className="
                      text-[10px]
                      text-ink-muted
                    "
                  >
                    Pendentes
                  </p>

                </div>

              </div>

            </section>
          )
        }


        {
          ehUltimaCategoria &&
          (
            <section
              className="
                rounded-[9px]
                border border-line
                bg-white
                p-4
              "
            >

              <label
                htmlFor="observacoes-gerais-mobile"
                className="
                  text-xs
                  font-semibold
                  text-ink-secondary
                "
              >
                Observações gerais
              </label>


              <textarea
                id="observacoes-gerais-mobile"
                value={
                  observacoesGerais
                }
                onChange={
                  (
                    event
                  ) =>
                    setObservacoesGerais(
                      event
                        .target
                        .value
                    )
                }
                rows={4}
                placeholder="Observação final sobre o checklist..."
                className="
                  mt-1.5
                  w-full
                  resize-none
                  rounded-[8px]
                  border
                  border-line-strong
                  bg-white
                  px-3 py-2.5
                  text-base
                  text-ink
                  outline-none
                  placeholder:text-ink-faint
                  focus:border-navy-700
                  focus:ring-2
                  focus:ring-navy-700/10
                "
              />

            </section>
          )
        }


        {
          ehUltimaCategoria &&
          todasPendencias
            .length > 0 &&
          (
            <div
              className="
                flex items-start
                gap-2.5
                rounded-[9px]
                border
                border-state-warn/20
                bg-state-warn-bg
                px-4 py-3
              "
            >

              <AlertTriangle
                className="
                  mt-0.5
                  h-4 w-4
                  shrink-0
                  text-state-warn
                "
                strokeWidth={1.75}
              />


              <div>

                <p
                  className="
                    text-xs
                    font-semibold
                    text-state-warn
                  "
                >
                  {
                    todasPendencias.length
                  } pendência(s) antes do envio
                </p>


                <p
                  className="
                    mt-0.5
                    text-xs
                    leading-relaxed
                    text-state-warn/80
                  "
                >
                  Revise respostas, fotos, observações e detalhamentos obrigatórios.
                </p>

              </div>

            </div>
          )
        }

      </main>


      <footer
        className="
          fixed bottom-0
          left-1/2
          z-40
          w-full
          max-w-[480px]
          -translate-x-1/2
          border-t border-line
          bg-white
          px-3
          pb-[max(12px,env(safe-area-inset-bottom))]
          pt-3
        "
      >

        {
          ehUltimaCategoria
            ? (
                <button
                  type="button"
                  onClick={
                    abrirRevisao
                  }
                  disabled={
                    finalizando ||
                    todasPendencias
                      .length > 0
                  }
                  className="
                    flex min-h-action
                    w-full
                    items-center
                    justify-center
                    gap-2
                    rounded-[8px]
                    bg-state-ok
                    px-4
                    text-sm
                    font-semibold
                    text-white
                    transition-colors
                    disabled:cursor-not-allowed
                    disabled:bg-line-strong
                    disabled:text-ink-muted
                  "
                >

                  {
                    finalizando
                      ? (
                          <Loader2
                            className="
                              h-4 w-4
                              animate-spin
                            "
                          />
                        )
                      : (
                          <CheckCircle2
                            className="h-4 w-4"
                            strokeWidth={1.75}
                          />
                        )
                  }


                  {
                    finalizando
                      ? 'Enviando...'
                      : todasPendencias
                          .length > 0
                        ? `${todasPendencias.length} pendência(s)`
                        : 'Revisar antes de enviar'
                  }

                </button>
              )

            : (
                <div
                  className="
                    grid
                    grid-cols-[48px_1fr]
                    gap-2
                  "
                >

                  <button
                    type="button"
                    aria-label="Etapa anterior"
                    onClick={
                      categoriaAnterior
                    }
                    className="
                      grid min-h-action
                      place-items-center
                      rounded-[8px]
                      border border-line
                      bg-white
                      text-ink-secondary
                      active:bg-surface-muted
                    "
                  >

                    <ChevronLeft
                      className="h-5 w-5"
                      strokeWidth={1.75}
                    />

                  </button>


                  <button
                    type="button"
                    onClick={
                      proximaCategoria
                    }
                    className="
                      flex min-h-action
                      items-center
                      justify-center
                      gap-2
                      rounded-[8px]
                      bg-navy-800
                      px-4
                      text-sm
                      font-semibold
                      text-white
                      active:bg-navy-900
                    "
                  >

                    Próxima etapa

                    <ChevronRight
                      className="h-4 w-4"
                      strokeWidth={1.75}
                    />

                  </button>

                </div>
              )
        }

      </footer>

    </div>
  )
}
