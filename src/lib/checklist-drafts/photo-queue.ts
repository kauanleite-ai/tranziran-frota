import type { DraftPayload } from './repository'
import { decodeMobileDraftSnapshot } from './mobile-snapshot'

export type DraftPhotoSlot = { kind: 'answer' | 'base' | 'damage'; id: string; label: string }
export type DraftPhotoCapture = { id: string; slot: DraftPhotoSlot; path: string; name: string; mime: string; blob: Blob }
export type DraftPhoto = DraftPhotoCapture & { uploaded: boolean }

export function slotPhotos(payload: DraftPayload, slot: DraftPhotoSlot) {
  const snapshot = decodeMobileDraftSnapshot(payload.phase === 'submitting' ? payload.snapshot : payload)
  if (slot.kind === 'answer') return snapshot.answers.find(([id]) => id === slot.id)?.[1].fotos ?? null
  if (slot.kind === 'base') return snapshot.nature === 'inicial' ? (snapshot.basePhotos[slot.id] ?? []) : null
  return snapshot.damage.avarias.find(damage => damage.local_id === slot.id)?.fotos ?? null
}
export function sameSlot(a: DraftPhotoSlot, b: DraftPhotoSlot) { return a.kind === b.kind && a.id === b.id }
export function photoResult(photo: DraftPhotoCapture) {
  return { storage_path: photo.path, nome_original: photo.name, tamanho_bytes: photo.blob.size, mime_type: photo.mime }
}
export function isDraftPhoto(value: unknown): value is DraftPhoto {
  if (!value || typeof value !== 'object') return false
  const photo = value as Partial<DraftPhoto>
  return typeof photo.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(photo.id) &&
    !!photo.slot && ['answer', 'base', 'damage'].includes(photo.slot.kind) && typeof photo.slot.id === 'string' && !!photo.slot.id &&
    typeof photo.slot.label === 'string' && typeof photo.path === 'string' && new RegExp(`/${photo.id}\\.[a-zA-Z0-9]{1,10}$`).test(photo.path) &&
    typeof photo.name === 'string' && typeof photo.mime === 'string' && photo.mime.startsWith('image/') &&
    photo.blob instanceof Blob && photo.blob.type === photo.mime && photo.blob.size > 0 && photo.blob.size <= 15 * 1024 * 1024 && typeof photo.uploaded === 'boolean'
}
export function photoPathMatchesDraft(payload: DraftPayload, draftId: string, photo: DraftPhoto) {
  const snapshot = decodeMobileDraftSnapshot(payload.phase === 'submitting' ? payload.snapshot : payload)
  const prefix = `${snapshot.vehicleId}/${snapshot.nature}-mobile-${draftId}`
  const folder = photo.path.slice(0, photo.path.lastIndexOf('/'))
  if (photo.slot.kind === 'answer') return folder === prefix || folder === `${prefix}/${photo.slot.id}`
  if (photo.slot.kind === 'damage') return folder === `${prefix}/avarias-visuais/${photo.slot.id}`
  return folder.startsWith(`${prefix}/base/`) && /^[a-zA-Z0-9_-]+$/.test(folder.slice(`${prefix}/base/`.length))
}
export function photoAcknowledged(payload: DraftPayload, photo: DraftPhoto) {
  if (!photo.uploaded) return false
  const result = photoResult(photo)
  return !!slotPhotos(payload, photo.slot)?.some(value => value.storage_path === result.storage_path &&
    value.nome_original === result.nome_original && value.tamanho_bytes === result.tamanho_bytes && value.mime_type === result.mime_type)
}

/** Stable remote path. A lost response can be reconciled only by reading identical bytes. */
export async function sendCapturedPhoto(photo: DraftPhoto, send: (path: string, blob: Blob, mime: string) => Promise<void>, read: (path: string) => Promise<Blob>) {
  if (photo.uploaded) return photoResult(photo)
  try { await send(photo.path, photo.blob, photo.mime) }
  catch (uploadError) {
    let remote: Blob
    try { remote = await read(photo.path) } catch { throw uploadError }
    if (remote.size !== photo.blob.size) throw uploadError
    const localBytes = new Uint8Array(await photo.blob.arrayBuffer())
    const remoteBytes = new Uint8Array(await remote.arrayBuffer())
    if (!localBytes.every((byte, index) => byte === remoteBytes[index])) throw uploadError
  }
  return photoResult(photo)
}
