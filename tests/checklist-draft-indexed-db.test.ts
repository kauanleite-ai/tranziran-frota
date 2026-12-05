import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { createIndexedChecklistDraftRepository } from '../src/lib/checklist-drafts/indexed-db'
import { createLocalChecklistDraftRepository, draftStorageKey } from '../src/lib/checklist-drafts/local-storage'

function fixture() {
  const entries = new Map<string, string>()
  const storage = {
    get length() { return entries.size },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
  const indexedDB = new IDBFactory()
  const options = { indexedDB, keyRange: IDBKeyRange, legacy: storage }
  return { entries, storage, legacy: createLocalChecklistDraftRepository(storage), repo: createIndexedChecklistDraftRepository(options), reopen: () => createIndexedChecklistDraftRepository(options) }
}
const input = { userId: 'u', id: '1', payload: { phase: 'editing', km: 0, fotos: ['ref'] } }

describe('IndexedDB para rascunhos online', () => {
  it('importa identidade, dados, revisão e data sem apagar origem', async () => {
    const { legacy, repo, entries } = fixture()
    await legacy.save(input, null)
    const original = await legacy.save(input, 1)
    expect(await repo.get('u', '1')).toEqual(original)
    expect(entries.size).toBe(1)
  })
  it('persiste alterações e recupera em outra instância', async () => {
    const { repo, reopen } = fixture()
    await repo.save(input, null)
    const changed = await repo.save({ ...input, payload: { ...input.payload, km: 12 } }, 1)
    expect(await reopen().get('u', '1')).toEqual(changed)
  })
  it('não ressuscita registro migrado e descartado', async () => {
    const { legacy, repo, reopen } = fixture()
    await legacy.save(input, null)
    await repo.list('u')
    await repo.remove('u', '1', 1)
    expect(await reopen().get('u', '1')).toBeNull()
  })
  it('não ressuscita confirmação de envio após reabertura', async () => {
    const { legacy, repo, reopen } = fixture()
    await legacy.save({ ...input, payload: { ...input.payload, phase: 'submitting' } }, null)
    const draft = await repo.get('u', '1')
    expect(draft?.payload.phase).toBe('submitting')
    await repo.remove('u', '1', 1)
    expect((await reopen().list('u')).drafts).toEqual([])
  })
  it('separa usuários e identificadores com separadores', async () => {
    const { legacy, repo } = fixture()
    await legacy.save(input, null)
    await legacy.save({ ...input, userId: 'u:1', id: 'x' }, null)
    expect((await repo.list('u')).drafts.map(d => d.id)).toEqual(['1'])
    expect((await repo.list('u:1')).drafts.map(d => d.id)).toEqual(['x'])
  })
  it('preserva e isola entrada legada corrompida', async () => {
    const { legacy, entries, repo } = fixture()
    await legacy.save(input, null)
    const key = draftStorageKey('u', 'broken')
    entries.set(key, '{')
    expect((await repo.list('u')).corruptedKeys).toEqual([key])
    expect(await repo.get('u', '1')).not.toBeNull()
    await expect(repo.get('u', 'broken')).rejects.toThrow(/corrompido/)
    await expect(repo.remove('u', 'broken', 1)).rejects.toThrow(/corrompido/)
    expect(entries.get(key)).toBe('{')
  })
  it('serializa importação simultânea em duas instâncias', async () => {
    const { legacy, repo, reopen } = fixture()
    const original = await legacy.save(input, null)
    expect(await Promise.all([repo.get('u', '1'), reopen().get('u', '1')])).toEqual([original, original])
  })
  it('somente uma atualização da mesma revisão é aceita', async () => {
    const { repo, reopen } = fixture()
    await repo.save(input, null)
    const results = await Promise.allSettled([repo.save(input, 1), reopen().save(input, 1)])
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect((await repo.get('u', '1'))?.revision).toBe(2)
  })
  it('somente uma criação concorrente do mesmo ID é aceita', async () => {
    const { repo, reopen } = fixture()
    const results = await Promise.allSettled([repo.save(input, null), reopen().save(input, null)])
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
  })
  it('impede envios pendentes simultâneos em rascunhos diferentes', async () => {
    const { repo, reopen } = fixture()
    await repo.save(input, null)
    await repo.save({ ...input, id: '2' }, null)
    const pending = { ...input.payload, phase: 'submitting' }
    const results = await Promise.allSettled([repo.save({ ...input, payload: pending }, 1), reopen().save({ ...input, id: '2', payload: pending }, 1)])
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect((await repo.list('u')).drafts.filter(d => d.payload.phase === 'submitting')).toHaveLength(1)
  })
  it('não descarta edição com outro envio protegido', async () => {
    const { repo } = fixture()
    await repo.save(input, null)
    await repo.save({ ...input, id: '2' }, null)
    await repo.save({ ...input, payload: { ...input.payload, phase: 'submitting' } }, 1)
    await expect(repo.remove('u', '2', 1)).rejects.toThrow(/protegido/)
  })
  it('detecta mudança da versão antiga após a migração', async () => {
    const { repo, legacy } = fixture()
    await legacy.save(input, null)
    await repo.list('u')
    await legacy.save(input, 1)
    await expect(repo.list('u')).rejects.toThrow(/versão anterior/)
  })
  it('propaga falha de leitura legada e permite nova tentativa', async () => {
    const { storage, legacy, repo } = fixture()
    await legacy.save(input, null)
    const get = storage.getItem
    storage.getItem = () => { throw new Error('leitura indisponível') }
    await expect(repo.list('u')).rejects.toThrow(/indisponível/)
    storage.getItem = get
    expect((await repo.list('u')).drafts).toHaveLength(1)
  })
  it('não altera outras chaves nem o armazenamento offline', async () => {
    const { entries, repo } = fixture()
    entries.set('offline', 'dados')
    entries.set('tentativa', 'dados')
    await repo.save(input, null)
    await repo.remove('u', '1', 1)
    expect([...entries]).toEqual([['offline', 'dados'], ['tentativa', 'dados']])
  })
})
