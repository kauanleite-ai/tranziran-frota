import type { ChecklistDraft, DraftPayload } from './repository'

// Only editable data. Profile, item definitions and permissions must be fetched
// again before mounting the wizard; never restore them from local storage.
export type MobileDraftHeader = {
  vehicleId: string
  driverId: string
  profileId: string
  profileCode: string
  contextId: string
  templateVersionId: string
  nature: 'inicial' | 'periodico' | 'operacional'
  km: number
  kmOrigin: 'questar' | 'manual' | 'nao_aplica'
  kmReadingId: string | null
  kmReason: string
  startedAt: string
}

type Photo = { storage_path: string; nome_original: string; tamanho_bytes: number; mime_type: string }
type Tire = { localId: string; lado: '' | 'E' | 'D' | 'estepe'; eixo: '' | '1' | '2'; posicao: '' | 'interno' | 'externo' | 'estepe'; defeito_ids: string[] }
type Answer = {
  resposta: null | 'ok' | 'nao_tem' | 'nao_ok' | 'nao_aplica'
  observacao: string
  fotos: Photo[]
  defeito_ids?: string[]
  defeitos_obrigatorios?: boolean
  pneus?: Tire[]
  detalhamento_incompleto?: boolean
}
type Damage = {
  local_id: string
  zona_codigo: 'dianteira' | 'lateral_esquerda_dianteira' | 'lateral_direita_dianteira' | 'lateral_esquerda_traseira' | 'lateral_direita_traseira' | 'traseira' | 'teto' | 'vidros'
  zona_nome: string
  tipo_avaria: '' | 'amassado' | 'risco' | 'trinca' | 'quebrado' | 'pintura' | 'outro'
  descricao: string
  fotos: Photo[]
}
type DamageState = { modo: 'nao_informado' | 'sem_avarias' | 'com_avarias'; avarias: Damage[] }
export type MobileWizardDraftState = {
  categoryIndex: number
  reviewing: boolean
  basePhotosCompleted: boolean
  observations: string
  answers: ReadonlyMap<string, Answer>
  selectedValidations: ReadonlySet<string>
  basePhotos: Record<string, Photo[]>
  damage: DamageState
}
export type MobileDraftSnapshot = MobileDraftHeader & {
  snapshotVersion: 1
  phase: 'editing'
  categoryIndex: number
  reviewing: boolean
  basePhotosCompleted: boolean
  observations: string
  answers: [string, Answer][]
  selectedValidations: string[]
  basePhotos: Record<string, Photo[]>
  damage: DamageState
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
}
const string = (value: unknown): value is string => typeof value === 'string'
const id = (value: unknown): value is string => string(value) && value.trim().length > 0
const bool = (value: unknown): value is boolean => typeof value === 'boolean'
const oneOf = (value: unknown, allowed: readonly unknown[]) => allowed.includes(value)
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const ids = (value: unknown): value is string[] => Array.isArray(value) && value.every(id) && new Set(value).size === value.length
const keys = (value: Record<string, unknown>, allowed: string[]) => Object.keys(value).every(key => allowed.includes(key))
const arrayOf = (value: unknown, check: (item: unknown) => boolean) => Array.isArray(value) && value.every(check)
const optional = (value: unknown, check: (item: unknown) => boolean) => value === undefined || check(value)

function photo(value: unknown): value is Photo {
  return record(value) && keys(value, ['storage_path', 'nome_original', 'tamanho_bytes', 'mime_type']) &&
    id(value.storage_path) && string(value.nome_original) && nonnegative(value.tamanho_bytes) &&
    Number.isSafeInteger(value.tamanho_bytes) && id(value.mime_type)
}
function tire(value: unknown): value is Tire {
  return record(value) && keys(value, ['localId', 'lado', 'eixo', 'posicao', 'defeito_ids']) &&
    id(value.localId) && oneOf(value.lado, ['', 'E', 'D', 'estepe']) && oneOf(value.eixo, ['', '1', '2']) &&
    oneOf(value.posicao, ['', 'interno', 'externo', 'estepe']) && ids(value.defeito_ids)
}
function answer(value: unknown): value is Answer {
  return record(value) && keys(value, ['resposta', 'observacao', 'fotos', 'defeito_ids', 'defeitos_obrigatorios', 'pneus', 'detalhamento_incompleto']) &&
    oneOf(value.resposta, [null, 'ok', 'nao_tem', 'nao_ok', 'nao_aplica']) && string(value.observacao) && arrayOf(value.fotos, photo) &&
    optional(value.defeito_ids, ids) && optional(value.defeitos_obrigatorios, bool) &&
    optional(value.pneus, items => arrayOf(items, tire)) && optional(value.detalhamento_incompleto, bool)
}
function damage(value: unknown): value is Damage {
  return record(value) && keys(value, ['local_id', 'zona_codigo', 'zona_nome', 'tipo_avaria', 'descricao', 'fotos']) &&
    id(value.local_id) && oneOf(value.zona_codigo, ['dianteira', 'lateral_esquerda_dianteira', 'lateral_direita_dianteira', 'lateral_esquerda_traseira', 'lateral_direita_traseira', 'traseira', 'teto', 'vidros']) &&
    string(value.zona_nome) && oneOf(value.tipo_avaria, ['', 'amassado', 'risco', 'trinca', 'quebrado', 'pintura', 'outro']) && string(value.descricao) && arrayOf(value.fotos, photo)
}
function damageState(value: unknown): value is DamageState {
  return record(value) && keys(value, ['modo', 'avarias']) && oneOf(value.modo, ['nao_informado', 'sem_avarias', 'com_avarias']) && arrayOf(value.avarias, damage)
}
function basePhotos(value: unknown): value is Record<string, Photo[]> {
  return record(value) && Object.entries(value).every(([key, photos]) => id(key) && arrayOf(photos, photo))
}
function entries(value: unknown): value is [string, Answer][] {
  return Array.isArray(value) && value.every(entry => Array.isArray(entry) && entry.length === 2 && id(entry[0]) && answer(entry[1])) &&
    new Set(value.map(entry => entry[0])).size === value.length
}
function header(value: Record<string, unknown>) {
  return id(value.vehicleId) && string(value.driverId) && id(value.profileId) && id(value.profileCode) && id(value.contextId) && id(value.templateVersionId) &&
    oneOf(value.nature, ['inicial', 'periodico', 'operacional']) && nonnegative(value.km) && oneOf(value.kmOrigin, ['questar', 'manual', 'nao_aplica']) &&
    (value.kmReadingId === null || id(value.kmReadingId)) && string(value.kmReason) && string(value.startedAt) && Number.isFinite(Date.parse(value.startedAt)) &&
    (value.profileCode === 'carreta_p4' ? value.km === 0 && value.kmOrigin === 'nao_aplica' : value.kmOrigin !== 'nao_aplica')
}
export function decodeMobileDraftSnapshot(value: unknown): MobileDraftSnapshot {
  if (!record(value) || !keys(value, ['snapshotVersion', 'phase', 'vehicleId', 'driverId', 'profileId', 'profileCode', 'contextId', 'templateVersionId', 'nature', 'km', 'kmOrigin', 'kmReadingId', 'kmReason', 'startedAt', 'categoryIndex', 'reviewing', 'basePhotosCompleted', 'observations', 'answers', 'selectedValidations', 'basePhotos', 'damage']) ||
    value.snapshotVersion !== 1 || value.phase !== 'editing' || !header(value) ||
    !nonnegative(value.categoryIndex) || !Number.isSafeInteger(value.categoryIndex) || !bool(value.reviewing) || !bool(value.basePhotosCompleted) ||
    !string(value.observations) || !entries(value.answers) || !ids(value.selectedValidations) || !basePhotos(value.basePhotos) || !damageState(value.damage)) {
    throw new Error('Rascunho incompatível ou corrompido. Dados originais preservados.')
  }
  return value as MobileDraftSnapshot
}

export function encodeMobileDraftSnapshot(header: MobileDraftHeader, state: MobileWizardDraftState): DraftPayload {
  const answers = Array.from(state.answers, ([itemId, value]): [string, Answer] => {
    // The live editor has optional fields; omit only known undefined fields.
    // Unknown fields or invalid values must fail instead of being lost.
    if (!answer(value)) throw new Error('Resposta de rascunho incompatível.')
    const normalized = { ...value }
    for (const field of ['defeito_ids', 'defeitos_obrigatorios', 'pneus', 'detalhamento_incompleto'] as const) {
      if (normalized[field] === undefined) delete normalized[field]
    }
    return [itemId, normalized]
  })
  const snapshot = decodeMobileDraftSnapshot({ ...header, snapshotVersion: 1, phase: 'editing', categoryIndex: state.categoryIndex,
    reviewing: state.reviewing, basePhotosCompleted: state.basePhotosCompleted, observations: state.observations,
    answers, selectedValidations: [...state.selectedValidations], basePhotos: state.basePhotos, damage: state.damage })
  return snapshot
}

export function restoreMobileWizardState(snapshot: MobileDraftSnapshot): MobileWizardDraftState {
  const value = decodeMobileDraftSnapshot(snapshot)
  return { categoryIndex: value.categoryIndex, reviewing: value.reviewing, basePhotosCompleted: value.basePhotosCompleted,
    observations: value.observations, answers: new Map(value.answers), selectedValidations: new Set(value.selectedValidations),
    basePhotos: value.basePhotos, damage: value.damage }
}

// This context must be supplied by freshly authorized server data, not by the
// cached snapshot. Any incompatibility blocks recovery without deleting it.
export function assertMobileDraftResume(draft: ChecklistDraft, current: {
  userId: string; allowedVehicleIds: readonly string[]; allowedDriverIds: readonly string[];
  profileId: string; profileCode: string; templateVersionId: string; contextId: string; nature: MobileDraftHeader['nature'];
  categoryCount: number; editableItemIds: readonly string[]; validationKeys: readonly string[];
}): MobileDraftSnapshot {
  const value = decodeMobileDraftSnapshot(draft.payload)
  if (draft.userId !== current.userId || !current.allowedVehicleIds.includes(value.vehicleId) ||
    (value.driverId !== '' && !current.allowedDriverIds.includes(value.driverId)) ||
    value.profileId !== current.profileId || value.profileCode !== current.profileCode || value.templateVersionId !== current.templateVersionId ||
    value.contextId !== current.contextId || value.nature !== current.nature || value.categoryIndex >= current.categoryCount ||
    value.answers.length !== current.editableItemIds.length || value.answers.some(([key]) => !current.editableItemIds.includes(key)) ||
    value.selectedValidations.some(key => !current.validationKeys.includes(key))) {
    throw new Error('A configuração ou autorização mudou. Rascunho preservado; não é possível retomar automaticamente.')
  }
  return value
}
