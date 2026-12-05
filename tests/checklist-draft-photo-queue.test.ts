import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { createIndexedChecklistDraftRepository } from '../src/lib/checklist-drafts/indexed-db'
import { draftStorageKey } from '../src/lib/checklist-drafts/local-storage'
import { encodeMobileDraftSnapshot, type MobileDraftHeader } from '../src/lib/checklist-drafts/mobile-snapshot'
import { photoResult, sendCapturedPhoto, type DraftPhotoCapture, type DraftPhotoSlot } from '../src/lib/checklist-drafts/photo-queue'
import type { DraftPayload } from '../src/lib/checklist-drafts/repository'

const header: MobileDraftHeader = { vehicleId: 'vehicle', driverId: '', profileId: 'profile', profileCode: 'cavalo', contextId: 'context', templateVersionId: 'template', nature: 'periodico', km: 12, kmOrigin: 'manual', kmReadingId: null, kmReason: '', startedAt: '2026-12-05T12:00:00Z' }
const slot: DraftPhotoSlot = { kind: 'answer', id: 'item1', label: 'Painel' }
const otherSlot: DraftPhotoSlot = { kind: 'answer', id: 'item2', label: 'Pneu' }
function snapshot(first: ReturnType<typeof photoResult>[] = [], second: ReturnType<typeof photoResult>[] = []): DraftPayload {
  return encodeMobileDraftSnapshot(header, { categoryIndex: 0, reviewing: false, basePhotosCompleted: true, observations: '', answers: new Map([
    ['item1', { resposta: 'nao_ok', observacao: 'Defeito', fotos: first }], ['item2', { resposta: null, observacao: '', fotos: second }],
  ]), selectedValidations: new Set(), basePhotos: {}, damage: { modo: 'nao_informado', avarias: [] } })
}
function capture(target = slot, draftId = 'draft'): DraftPhotoCapture {
  const id = crypto.randomUUID()
  return { id, slot: target, path: `vehicle/periodico-mobile-${draftId}/${id}.jpg`, name: 'foto.jpg', mime: 'image/jpeg', blob: new Blob(['evidência'], { type: 'image/jpeg' }) }
}
function fixture() {
  const indexedDB = new IDBFactory()
  const options = { indexedDB, keyRange: IDBKeyRange, legacy: { length: 0, key: () => null, getItem: () => null }, name: 'test-drafts' }
  const repo = createIndexedChecklistDraftRepository(options)
  return { indexedDB, options, repo, reopen: () => createIndexedChecklistDraftRepository(options) }
}
const owner = 'user'
const input = { userId: owner, id: 'draft', payload: snapshot() }
async function ready() {
  const f = fixture()
  await f.repo.save(input, null)
  return f
}

describe('fila de fotografias de rascunho mobile', () => {
  it('atualiza banco v1 sem apagar registros ou marcador de importação', async () => {
    const { indexedDB, options, repo } = fixture()
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(options.name, 1)
      req.onupgradeneeded = () => { req.result.createObjectStore('drafts'); req.result.createObjectStore('legacyImports') }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const previous = { ...input, version: 1, revision: 3, updatedAt: '2026-12-05T12:00:00Z' }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['drafts', 'legacyImports'], 'readwrite')
      tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error)
      tx.objectStore('drafts').put(JSON.stringify(previous), draftStorageKey(owner, 'draft'))
      tx.objectStore('legacyImports').put('[]', owner)
    })
    db.close()
    expect(await repo.get(owner, 'draft')).toEqual(previous)
    expect(await repo.listPhotos(owner, 'draft')).toEqual([])
  })
  it('guarda todos os Blobs antes de enviar e recupera após reabrir', async () => {
    const { repo, reopen } = await ready(); const a = capture(), b = capture()
    await repo.capturePhotos(owner, 'draft', [a, b], 4, 0)
    const list = await reopen().listPhotos(owner, 'draft')
    expect(list.map(photo => photo.id).sort()).toEqual([a.id, b.id].sort())
    expect(await list[0].blob.text()).toBe('evidência')
    expect(list.every(photo => !photo.uploaded)).toBe(true)
  })
  it('isola usuário e rascunho', async () => {
    const { repo } = await ready(); await repo.capturePhotos(owner, 'draft', [capture()], 4, 0)
    expect(await repo.listPhotos('other', 'draft')).toEqual([])
    expect(await repo.listPhotos(owner, 'other')).toEqual([])
  })
  it('rejeita caminho de outro checklist sem gravar lote parcial', async () => {
    const { repo } = await ready()
    await expect(repo.capturePhotos(owner, 'draft', [capture(), capture(slot, 'other')], 4, 0)).rejects.toThrow(/inválido/)
    expect(await repo.listPhotos(owner, 'draft')).toEqual([])
  })
  it('não grava foto sem item correspondente', async () => {
    const { repo } = await ready()
    await expect(repo.capturePhotos(owner, 'draft', [capture({ ...slot, id: 'inexistente' })], 4, 0)).rejects.toThrow(/item/)
  })
  it('respeita capacidade, inclusive fotos visíveis ainda não persistidas', async () => {
    const { repo } = await ready()
    await expect(repo.capturePhotos(owner, 'draft', [capture(), capture()], 3, 2)).rejects.toThrow(/Limite/)
    expect(await repo.listPhotos(owner, 'draft')).toEqual([])
  })
  it('serializa duas capturas concorrentes no mesmo item', async () => {
    const { repo, reopen } = await ready()
    const results = await Promise.allSettled([repo.capturePhotos(owner, 'draft', [capture()], 4, 0), reopen().capturePhotos(owner, 'draft', [capture()], 4, 0)])
    expect(results.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await repo.listPhotos(owner, 'draft')).toHaveLength(1)
  })
  it('separa itens com a mesma pasta remota', async () => {
    const { repo } = await ready()
    await repo.capturePhotos(owner, 'draft', [capture()], 4, 0)
    await repo.capturePhotos(owner, 'draft', [capture(otherSlot)], 4, 0)
    expect(await repo.listPhotos(owner, 'draft')).toHaveLength(2)
  })
  it('vincula fotos-base ao slot do checklist inicial', async () => {
    const { repo } = fixture()
    const base = { ...snapshot(), nature: 'inicial', basePhotosCompleted: false }
    await repo.save({ ...input, payload: base }, null)
    const photo = capture({ kind: 'base', id: 'base1', label: 'Frente' })
    photo.path = `vehicle/inicial-mobile-draft/base/FRENTE/${photo.id}.jpg`
    await repo.capturePhotos(owner, 'draft', [photo], 1, 0)
    await repo.markPhotoUploaded(owner, 'draft', photo.id)
    await repo.save({ ...input, payload: { ...base, basePhotos: { base1: [photoResult(photo)] } } }, 1)
    expect(await repo.listPhotos(owner, 'draft')).toEqual([])
  })
  it('vincula fotos de avaria ao ID local da avaria', async () => {
    const { repo } = fixture()
    const damage = { local_id: 'avaria1', zona_codigo: 'dianteira', zona_nome: 'Frente', tipo_avaria: 'risco', descricao: 'Risco', fotos: [] }
    const withDamage: DraftPayload = { ...snapshot(), damage: { modo: 'com_avarias', avarias: [damage] } }
    await repo.save({ ...input, payload: withDamage }, null)
    const photo = capture({ kind: 'damage', id: 'avaria1', label: 'Frente' })
    photo.path = `vehicle/periodico-mobile-draft/avarias-visuais/avaria1/${photo.id}.jpg`
    await repo.capturePhotos(owner, 'draft', [photo], 3, 0)
    await repo.markPhotoUploaded(owner, 'draft', photo.id)
    await repo.save({ ...input, payload: { ...withDamage, damage: { modo: 'com_avarias', avarias: [{ ...damage, fotos: [photoResult(photo)] }] } } }, 1)
    expect(await repo.listPhotos(owner, 'draft')).toEqual([])
  })
  it('não perde Blob quando upload terminou mas rascunho ainda não foi salvo', async () => {
    const { repo, reopen } = await ready(); const photo = capture()
    await repo.capturePhotos(owner, 'draft', [photo], 4, 0)
    await repo.markPhotoUploaded(owner, 'draft', photo.id)
    expect((await reopen().listPhotos(owner, 'draft'))[0].uploaded).toBe(true)
    expect((await repo.get(owner, 'draft'))?.revision).toBe(1)
  })
  it('confirma vínculo e remove Blob somente com o snapshot correto', async () => {
    const { repo } = await ready(); const photo = capture()
    await repo.capturePhotos(owner, 'draft', [photo], 4, 0)
    await repo.markPhotoUploaded(owner, 'draft', photo.id)
    await repo.save({ ...input, payload: snapshot([photoResult(photo)]) }, 1)
    expect(await repo.listPhotos(owner, 'draft')).toEqual([])
    expect((await repo.get(owner, 'draft'))?.payload).toEqual(snapshot([photoResult(photo)]))
  })
  it('não confirma foto vinculada ao item errado', async () => {
    const { repo } = await ready(); const photo = capture()
    await repo.capturePhotos(owner, 'draft', [photo], 4, 0)
    await repo.markPhotoUploaded(owner, 'draft', photo.id)
    await repo.save({ ...input, payload: snapshot([], [photoResult(photo)]) }, 1)
    expect(await repo.listPhotos(owner, 'draft')).toHaveLength(1)
  })
  it('bloqueia finalização com fotos não confirmadas e mantém todos os dados', async () => {
    const { repo } = await ready(); const a = capture(), b = capture(otherSlot)
    await repo.capturePhotos(owner, 'draft', [a], 4, 0)
    await repo.capturePhotos(owner, 'draft', [b], 4, 0)
    await repo.markPhotoUploaded(owner, 'draft', a.id)
    await expect(repo.save({ ...input, payload: { phase: 'submitting', snapshot: snapshot([photoResult(a)]) } }, 1)).rejects.toThrow(/fotos locais/)
    expect(await repo.listPhotos(owner, 'draft')).toHaveLength(2)
    expect((await repo.get(owner, 'draft'))?.revision).toBe(1)
  })
  it('rejeita captura depois de proteger o envio', async () => {
    const { repo } = await ready()
    await repo.save({ ...input, payload: { phase: 'submitting', snapshot: input.payload } }, 1)
    await expect(repo.capturePhotos(owner, 'draft', [capture()], 4, 0)).rejects.toThrow(/edição/)
  })
  it('descarta somente a cópia local solicitada', async () => {
    const { repo } = await ready(); const a = capture(), b = capture()
    await repo.capturePhotos(owner, 'draft', [a, b], 4, 0)
    await repo.discardPhoto(owner, 'draft', a.id)
    expect((await repo.listPhotos(owner, 'draft')).map(photo => photo.id)).toEqual([b.id])
  })
  it('ao descartar rascunho, remove fotos locais desse registro e não recria por callback tardio', async () => {
    const { repo } = await ready(); const photo = capture()
    await repo.capturePhotos(owner, 'draft', [photo], 4, 0)
    await repo.save({ ...input, id: 'other' }, null)
    await repo.capturePhotos(owner, 'other', [capture(slot, 'other')], 4, 0)
    await repo.remove(owner, 'draft', 1)
    await expect(repo.markPhotoUploaded(owner, 'draft', photo.id)).rejects.toThrow(/edição/)
    expect(await repo.listPhotos(owner, 'draft')).toEqual([])
    expect(await repo.listPhotos(owner, 'other')).toHaveLength(1)
  })
  it('usa caminho fixo e não consulta servidor em caso de upload confirmado', async () => {
    const photo = { ...capture(), uploaded: false }; const paths: string[] = []
    const result = await sendCapturedPhoto(photo, async path => { paths.push(path) }, async () => { throw new Error('consulta inesperada') })
    expect(paths).toEqual([photo.path]); expect(result).toEqual(photoResult(photo))
  })
  it('recupera confirmação perdida somente com bytes idênticos', async () => {
    const photo = { ...capture(), uploaded: false }
    const result = await sendCapturedPhoto(photo, async () => { throw new Error('conexão interrompida') }, async () => photo.blob.slice())
    expect(result).toEqual(photoResult(photo))
  })
  it('não aceita arquivo remoto diferente mesmo com tamanho igual', async () => {
    const photo = { ...capture(), uploaded: false }
    await expect(sendCapturedPhoto(photo, async () => { throw new Error('conflito') }, async () => new Blob([new Uint8Array(photo.blob.size)]))).rejects.toThrow('conflito')
  })
  it('recupera vínculo já enviado sem repetir upload', async () => {
    const photo = { ...capture(), uploaded: true }
    const unexpected = async (): Promise<never> => { throw new Error('rede inesperada') }
    expect(await sendCapturedPhoto(photo, unexpected, unexpected)).toEqual(photoResult(photo))
  })
})
