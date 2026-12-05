import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { createIndexedChecklistDraftRepository } from '../src/lib/checklist-drafts/indexed-db'
import { createLocalChecklistDraftRepository, draftStorageKey } from '../src/lib/checklist-drafts/local-storage'
import { encodeMobileDraftSnapshot, type MobileDraftHeader } from '../src/lib/checklist-drafts/mobile-snapshot'

const header: MobileDraftHeader = { vehicleId: 'vehicle', driverId: 'driver', profileId: 'profile', profileCode: 'cavalo', contextId: 'context', templateVersionId: 'template', nature: 'periodico', km: 12, kmOrigin: 'manual', kmReadingId: null, kmReason: '', startedAt: '2026-12-05T12:00:00Z' }
function input(id: string, changes: Partial<MobileDraftHeader> = {}, userId = 'owner') {
  return { userId, id, payload: encodeMobileDraftSnapshot({ ...header, ...changes }, { categoryIndex: 0, reviewing: false, basePhotosCompleted: true, observations: 'original', answers: new Map([['item', { resposta: 'nao_ok', observacao: 'defeito', fotos: [] }]]), selectedValidations: new Set(), basePhotos: {}, damage: { modo: 'nao_informado', avarias: [] } }) }
}
function fixture() {
  const entries = new Map<string, string>()
  const legacy = { get length() { return entries.size }, key: (i: number) => [...entries.keys()][i] ?? null, getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value) }, removeItem: (key: string) => { entries.delete(key) } }
  const options = { indexedDB: new IDBFactory(), keyRange: IDBKeyRange, legacy }
  return { entries, legacy: createLocalChecklistDraftRepository(legacy), repo: createIndexedChecklistDraftRepository(options), reopen: () => createIndexedChecklistDraftRepository(options) }
}

describe('início de checklist mobile sem duplicidade acidental', () => {
  it('cria o primeiro rascunho com identidade e revisão', async () => {
    const { repo } = fixture()
    const result = await repo.startMobileDraft(input('first'))
    expect(result.kind).toBe('created')
    expect((await repo.get('owner', 'first'))?.revision).toBe(1)
  })
  it('oferece o original sem sobrescrever respostas, fotos ou revisão', async () => {
    const { repo } = fixture()
    const original = await repo.save(input('first'), null)
    await repo.capturePhotos('owner', 'first', [{ id: '11111111-1111-4111-8111-111111111111', slot: {kind:'answer', id:'item', label:'Item'}, path: 'vehicle/periodico-mobile-first/11111111-1111-4111-8111-111111111111.jpg', name: 'foto.jpg', mime: 'image/jpeg', blob: new Blob(['foto'], {type:'image/jpeg'}) }], 3, 0)
    expect(await repo.startMobileDraft(input('second'))).toEqual({ kind: 'existing', drafts: [original] })
    expect(await repo.get('owner', 'first')).toEqual(original)
    expect(await repo.get('owner', 'second')).toBeNull()
    expect(await repo.listPhotos('owner', 'first')).toHaveLength(1)
  })
  it('serializa duas abas com IDs diferentes e a mesma inspeção', async () => {
    const { repo, reopen } = fixture()
    const results = await Promise.all([repo.startMobileDraft(input('one')), reopen().startMobileDraft(input('two'))])
    expect(results.map(r => r.kind).sort()).toEqual(['created', 'existing'])
    expect((await repo.list('owner')).drafts).toHaveLength(1)
  })
  it('não cria outro apenas porque mudou o motorista ou hodômetro', async () => {
    const { repo } = fixture()
    const original = await repo.save(input('first'), null)
    expect(await repo.startMobileDraft(input('second', {driverId:'other', km: 100}))).toEqual({kind:'existing', drafts:[original]})
  })
  it('preserva rascunho de template anterior para revalidação', async () => {
    const { repo } = fixture()
    const original = await repo.save(input('first'), null)
    expect(await repo.startMobileDraft(input('second', {templateVersionId:'new-version', profileId:'new-profile-id'}))).toEqual({kind:'existing', drafts:[original]})
  })
  it('permite inspeções de outro veículo', async () => {
    const { repo } = fixture()
    await repo.startMobileDraft(input('first'))
    expect((await repo.startMobileDraft(input('second', {vehicleId:'other'}))).kind).toBe('created')
  })
  it('permite outro contexto, perfil ou natureza', async () => {
    const { repo } = fixture()
    await repo.startMobileDraft(input('first'))
    expect((await repo.startMobileDraft(input('context', {contextId:'other'}))).kind).toBe('created')
    expect((await repo.startMobileDraft(input('profile', {profileCode:'outro'}))).kind).toBe('created')
    expect((await repo.startMobileDraft(input('nature', {nature:'operacional'}))).kind).toBe('created')
  })
  it('separa usuários do mesmo dispositivo', async () => {
    const { repo } = fixture()
    await repo.startMobileDraft(input('first'))
    expect((await repo.startMobileDraft(input('second', {}, 'other'))).kind).toBe('created')
  })
  it('oferece todos os duplicados legados sem escolher ou apagar', async () => {
    const { repo, legacy } = fixture()
    await legacy.save(input('a'), null)
    await legacy.save(input('b'), null)
    const result = await repo.startMobileDraft(input('new'))
    expect(result.kind).toBe('existing')
    if (result.kind === 'existing') expect(result.drafts.map(d => d.id).sort()).toEqual(['a','b'])
    expect((await repo.list('owner')).drafts).toHaveLength(2)
  })
  it('bloqueia novo rascunho com tentativa protegida', async () => {
    const { repo } = fixture()
    const original = input('pending')
    await repo.save({...original, payload: {...original.payload, phase:'submitting'}}, null)
    await expect(repo.startMobileDraft(input('new'))).rejects.toThrow(/protegido/)
    expect(await repo.get('owner','new')).toBeNull()
  })
  it('não ignora registro legado corrompido', async () => {
    const { repo, entries } = fixture()
    const key = draftStorageKey('owner','broken')
    entries.set(key,'{')
    await expect(repo.startMobileDraft(input('new'))).rejects.toThrow(/protegido/)
    expect(entries.get(key)).toBe('{')
  })
  it('não ignora snapshot inválido apesar de envelope legível', async () => {
    const { repo } = fixture()
    const bad = await repo.save({userId:'owner',id:'broken',payload:{phase:'editing'}}, null)
    await expect(repo.startMobileDraft(input('new'))).rejects.toThrow()
    expect(await repo.get('owner','broken')).toEqual(bad)
  })
  it('permite iniciar depois de descarte explícito', async () => {
    const { repo } = fixture()
    await repo.startMobileDraft(input('first'))
    await repo.remove('owner','first',1)
    expect((await repo.startMobileDraft(input('second'))).kind).toBe('created')
    expect(await repo.get('owner','first')).toBeNull()
  })
})
