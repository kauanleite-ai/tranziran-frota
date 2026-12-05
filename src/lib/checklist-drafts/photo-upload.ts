import { prepararImagemParaPersistencia } from '@/lib/storage'
import { createClient } from '@/lib/supabase/client'
import { photoResult, sendCapturedPhoto, type DraftPhoto, type DraftPhotoCapture, type DraftPhotoSlot } from './photo-queue'

export async function prepareDraftPhoto(file: File, slot: DraftPhotoSlot, folder: string): Promise<DraftPhotoCapture> {
  if (!file.type.startsWith('image/') || file.size <= 0 || file.size > 15 * 1024 * 1024) throw new Error('Selecione uma imagem de até 15 MB.')
  const { blob, mimeType } = await prepararImagemParaPersistencia(file)
  const id = crypto.randomUUID()
  const extension = mimeType === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() ?? '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'jpg'
  return { id, slot, path: `${folder}/${id}.${extension}`, name: file.name, mime: mimeType, blob }
}

export async function uploadDraftPhoto(photo: DraftPhoto, owner: string) {
  if (photo.uploaded) return photoResult(photo)
  const client = createClient()
  const { data, error } = await client.auth.getUser()
  if (error || data.user?.id !== owner) throw new Error('Confirme o acesso do responsável para enviar as fotos locais.')
  const storage = client.storage.from('checklist-fotos')
  return sendCapturedPhoto(photo, async (path, blob, mime) => {
    const { error } = await storage.upload(path, blob, { contentType: mime, cacheControl: '3600', upsert: false })
    if (error) throw new Error(`Erro ao enviar foto: ${error.message}`)
  }, async path => {
    const { data, error } = await storage.download(path)
    if (error || !data) throw new Error('Não foi possível verificar a foto remota.')
    return data
  })
}
