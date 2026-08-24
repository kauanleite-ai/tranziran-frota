import type { DocumentoChecklistCentral } from '@/types/checklist-documentos'
import type {
  DefeitoChecklistPossivel,
  PneuProblemaEdicao,
} from '@/types/checklist-defeitos'

export const OFFLINE_SCHEMA_VERSION = 1
export const OFFLINE_SNAPSHOT_FORMAT = 'frota-checklist-v1'

export const SYNC_STATUS = {
  LOCAL_DRAFT: 'LOCAL_DRAFT',
  PENDING_SYNC: 'PENDING_SYNC',
  SYNCING: 'SYNCING',
  SYNCED: 'SYNCED',
  SYNC_ERROR: 'SYNC_ERROR',
  CONFLICT: 'CONFLICT',
} as const

export type SyncStatus =
  (typeof SYNC_STATUS)[keyof typeof SYNC_STATUS]

export const SYNC_STATUS_LABEL: Record<SyncStatus, string> = {
  LOCAL_DRAFT: 'Salvo neste dispositivo',
  PENDING_SYNC: 'Aguardando sincronização',
  SYNCING: 'Sincronizando',
  SYNCED: 'Sincronizado',
  SYNC_ERROR: 'Erro ao sincronizar',
  CONFLICT: 'Requer revisão',
}

export const SYNC_ERROR_KIND = {
  RETRYABLE: 'RETRYABLE',
  CONFLICT: 'CONFLICT',
  AUTH_REQUIRED: 'AUTH_REQUIRED',
  PERMANENT_ERROR: 'PERMANENT_ERROR',
} as const

export type SyncErrorKind =
  (typeof SYNC_ERROR_KIND)[keyof typeof SYNC_ERROR_KIND]

export const PHOTO_SYNC_STATUS = {
  PENDING: 'PENDING',
  UPLOADING: 'UPLOADING',
  UPLOADED: 'UPLOADED',
} as const

export type PhotoSyncStatus =
  (typeof PHOTO_SYNC_STATUS)[keyof typeof PHOTO_SYNC_STATUS]

export const OPERATION_STAGE = {
  PHOTOS: 'PHOTOS',
  DATABASE: 'DATABASE',
  CONFIRMED: 'CONFIRMED',
} as const

export type OperationStage =
  (typeof OPERATION_STAGE)[keyof typeof OPERATION_STAGE]

export type NaturezaChecklistOffline =
  | 'inicial'
  | 'periodico'
  | 'operacional'

export type OfflineContexto = {
  contexto_id: string
  contexto_codigo: string
  contexto_nome: string
  contexto_descricao: string | null
  natureza: NaturezaChecklistOffline
  padrao: boolean
}

export type OfflinePendenciaAtiva = {
  ordem_id: string
  ordem_numero: number
  modulo_id: string | null
  modulo_codigo: string | null
  modulo_nome: string | null
  item_id: string
  item_nome: string
  defeito_id: string
  defeito_nome: string
  status_ordem: string
  bloqueia_veiculo: boolean
  contexto_chave: unknown
  criado_em: string
}

export type OfflineChecklistItem = {
  id: string
  nome: string
  descricao: string | null
  tipo_resposta?: string
  exige_foto: boolean
  exige_obs_se_nao_ok: boolean
  item_critico: boolean
  tipo_detalhamento?: 'padrao' | 'pneu' | 'foto_evidencia'
  ordem?: number
  foto_politica?: {
    exige_na_natureza: boolean
    exige_se_nao_ok: boolean
  }
  defeitos_possiveis?: DefeitoChecklistPossivel[]
  documento_central?: DocumentoChecklistCentral | null
}

export type OfflineChecklistCategoria = {
  id: string
  nome: string
  descricao: string | null
  ordem?: number
  checklist_items: OfflineChecklistItem[]
}

export type OfflineFotoBaseSlot = {
  id: string
  codigo: string
  nome: string
  descricao: string | null
  ordem: number
  obrigatoria: boolean
}

export type OfflineVehicleSummary = {
  id: string
  placa: string
  codigo_frota: string | null
  tipo: string
  km_atual: number | null
  checklist_base_concluido: boolean
  checklist_perfil_id?: string | null
}

export type OfflineDriverSummary = {
  id: string
  nome: string
  matricula: string
}

export type OfflinePermission = {
  modulo_id: string
  modulo_codigo: string
  pode_visualizar: boolean
  pode_criar: boolean
  pode_editar: boolean
  pode_aprovar: boolean
}

export type OfflineSnapshotPayload = {
  identity: {
    user_id: string
    nome: string
    email: string | null
    perfil: string
  }
  permissions: OfflinePermission[]
  vehicles: OfflineVehicleSummary[]
  drivers: OfflineDriverSummary[]
  checklist: {
    veiculo: OfflineVehicleSummary & Record<string, unknown>
    perfil: {
      id: string
      codigo: string
      nome: string
      layout_mobile: string
      controlador_modulo_id: string | null
      intervalo_dias: number
    }
    template_version_id: string
    template_nome: string
    versao: number
    natureza: NaturezaChecklistOffline
    contexto: OfflineContexto
    contextos_disponiveis: OfflineContexto[]
    pendencias_ativas: OfflinePendenciaAtiva[]
    categorias: OfflineChecklistCategoria[]
  }
  base_photo_slots: OfflineFotoBaseSlot[]
  custody: {
    offline_supported: false
    reason: string
    remote_state_captured_at: string
  }
}

export type OfflineSnapshot = {
  id: string
  userId: string
  vehicleId: string
  profileCode: string
  templateVersionId: string
  version: string
  format: typeof OFFLINE_SNAPSHOT_FORMAT
  syncedAt: string
  payload: OfflineSnapshotPayload
}

export type OfflineAvaria = {
  local_id: string
  zona_codigo: string
  zona_nome: string
  tipo_avaria: string
  descricao: string
}

export type OfflineAvariasState = {
  modo: 'nao_informado' | 'sem_avarias' | 'com_avarias'
  avarias: OfflineAvaria[]
}

export type OfflineChecklist = {
  id: string
  operationId: string
  snapshotId: string
  userId: string
  vehicleId: string
  driverId: string | null
  nature: NaturezaChecklistOffline
  contextId: string
  km: number | null
  kmBaseline: number | null
  currentStep: number
  generalNotes: string
  inheritedValidationKeys: string[]
  visualDamages: OfflineAvariasState
  status: SyncStatus
  createdAt: string
  updatedAt: string
  finalizedAt: string | null
  syncedAt: string | null
  frozenPayload: OfflineChecklistSubmission | null
  fingerprint: string | null
  serverChecklistId: string | null
}

export type OfflineAnswer = {
  id: string
  checklistId: string
  itemId: string
  answer: 'ok' | 'nao_tem' | 'nao_ok' | 'nao_aplica' | null
  notes: string
  defectIds: string[]
  defectContext: Record<string, Record<string, string | number | boolean | null>>
  tires: PneuProblemaEdicao[]
  updatedAt: string
}

export type OfflinePhotoOwner = 'ANSWER' | 'BASE' | 'VISUAL_DAMAGE'

export type OfflinePhoto = {
  id: string
  checklistId: string
  ownerType: OfflinePhotoOwner
  ownerId: string
  storagePath: string
  originalName: string
  sizeBytes: number
  mimeType: string
  blob: Blob
  status: PhotoSyncStatus
  createdAt: string
  uploadedAt: string | null
  lastError: string | null
}

export type OfflineOperation = {
  id: string
  checklistId: string
  userId: string
  type: 'FINALIZE_CHECKLIST'
  stage: OperationStage
  status: SyncStatus
  attempts: number
  createdAt: string
  updatedAt: string
  lastAttemptAt: string | null
  nextAttemptAt: string | null
  errorKind: SyncErrorKind | null
  errorMessage: string | null
}

export type SyncMetadata = {
  key: string
  value: unknown
  updatedAt: string
}

export type OfflinePhotoMetadata = {
  storage_path: string
  nome_original: string
  tamanho_bytes: number
  mime_type: string
}

export type OfflineChecklistSubmission = {
  checklist_id: string
  veiculo_id: string
  motorista_id?: string
  template_version_id: string
  checklist_perfil_id: string
  contexto_id: string
  tipo: NaturezaChecklistOffline
  km?: number
  observacoes_gerais?: string
  avarias_visuais?: {
    possui_avarias: boolean
    avarias: Array<{
      zona_codigo: string
      tipo_avaria: string
      descricao: string
      fotos: OfflinePhotoMetadata[]
    }>
  }
  respostas: Array<{
    item_id: string
    resposta: OfflineAnswer['answer']
    observacao?: string
    defeito_ids?: string[]
    defeitos_contexto?: OfflineAnswer['defectContext']
    pneus?: Array<{
      lado: string
      eixo: number | null
      posicao: string
      defeito_ids: string[]
    }>
    fotos?: OfflinePhotoMetadata[]
  }>
  fotos_base?: Array<OfflinePhotoMetadata & { slot_id: string }>
  pendencias_validacao?: Array<{
    ordem_id: string
    item_id: string
    defeito_id: string
    contexto_chave: unknown
  }>
  offline: {
    operation_id: string
    payload_hash: string
    snapshot_version: string
    snapshot_at: string
    km_baseline: number | null
    started_at: string
    finalized_at: string
  }
}
