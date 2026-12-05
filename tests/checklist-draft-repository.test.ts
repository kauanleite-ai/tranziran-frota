import { describe, expect, it } from 'vitest'
import { createLocalChecklistDraftRepository } from '../src/lib/checklist-drafts/local-storage'
import type { DraftPayload } from '../src/lib/checklist-drafts/repository'

function fixture() {
  const entries = new Map<string, string>()
  const storage = {
    get length() { return entries.size },
    key: (index: number) => Array.from(entries.keys())[index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
  return { entries, storage, repo: createLocalChecklistDraftRepository(storage) }
}
const input = { userId: 'a', id: '1', payload: { km: 0, respostas: [{ item: 'i', ok: false }], fotos: ['foto-1'] } }
const key = 'tranziran:checklist-draft:v1:a:1'

describe('repositório de rascunhos online', () => {
  it('cria e recupera dados em outra instância, incluindo o marcador de km zero', async () => {
    const { storage, repo } = fixture()
    const draft = await repo.save(input, null)
    expect(draft.revision).toBe(1)
    expect(await createLocalChecklistDraftRepository(storage).get('a', '1')).toEqual(draft)
  })
  it('separa usuários, inclusive identificadores com separadores', async () => {
    const { repo } = fixture()
    await repo.save(input, null)
    await repo.save({ ...input, userId: 'a:b', id: 'c' }, null)
    await repo.save({ ...input, userId: 'a', id: 'b:c' }, null)
    expect((await repo.list('a')).drafts).toHaveLength(2)
    expect((await repo.list('a:b')).drafts).toHaveLength(1)
    expect(await repo.get('b', '1')).toBeNull()
  })
  it('mantém vários rascunhos independentes', async () => {
    const { repo } = fixture()
    await repo.save(input, null)
    await repo.save({ ...input, id: '2' }, null)
    expect((await repo.list('a')).drafts.map((draft) => draft.id).sort()).toEqual(['1', '2'])
  })
  it('atualiza apenas com a revisão esperada', async () => {
    const { repo } = fixture()
    await repo.save(input, null)
    const updated = await repo.save({ ...input, payload: { km: 10 } }, 1)
    expect(updated.revision).toBe(2)
    await expect(repo.save(input, 1)).rejects.toThrow(/Recarregue/)
    expect(await repo.get('a', '1')).toEqual(updated)
  })
  it('não sobrescreve registro existente na criação', async () => {
    const { repo } = fixture()
    await repo.save(input, null)
    await expect(repo.save(input, null)).rejects.toThrow()
  })
  it('isola JSON corrompido e mantém os registros válidos', async () => {
    const { repo, entries } = fixture()
    entries.set(key, '{')
    await repo.save({ ...input, id: '2' }, null)
    expect((await repo.list('a')).drafts).toHaveLength(1)
    expect((await repo.list('a')).corruptedKeys).toEqual([key])
    expect(entries.get(key)).toBe('{')
  })
  it('rejeita identidade divergente e versão desconhecida', async () => {
    const { repo, entries } = fixture()
    const draft = await repo.save(input, null)
    entries.set(key, JSON.stringify({ ...draft, userId: 'outro' }))
    expect((await repo.list('a')).corruptedKeys).toEqual([key])
    entries.set(key, JSON.stringify({ ...draft, version: 2 }))
    await expect(repo.get('a', '1')).rejects.toThrow(/corrompido/)
  })
  it('não sobrescreve nem remove registro corrompido', async () => {
    const { repo, entries } = fixture()
    entries.set(key, '')
    await expect(repo.save(input, null)).rejects.toThrow(/corrompido/)
    await expect(repo.remove('a', '1', 1)).rejects.toThrow(/corrompido/)
    expect(entries.get(key)).toBe('')
  })
  it('descarta somente o registro e revisão solicitados', async () => {
    const { repo } = fixture()
    await repo.save(input, null)
    await repo.save({ ...input, id: '2' }, null)
    await expect(repo.remove('a', '1', 2)).rejects.toThrow()
    await repo.remove('a', '1', 1)
    expect(await repo.get('a', '1')).toBeNull()
    expect(await repo.get('a', '2')).not.toBeNull()
  })
  it('não recria registro descartado a partir de revisão antiga', async () => {
    const { repo } = fixture()
    await repo.save(input, null)
    await repo.remove('a', '1', 1)
    await expect(repo.save(input, 1)).rejects.toThrow()
  })
  it('propaga erro de leitura em vez de retornar lista vazia', async () => {
    const { repo, storage } = fixture()
    await repo.save(input, null)
    storage.getItem = () => { throw new Error('storage indisponível') }
    await expect(repo.get('a', '1')).rejects.toThrow(/indisponível/)
    await expect(repo.list('a')).rejects.toThrow(/indisponível/)
  })
  it('propaga quota excedida sem relatar sucesso ou perder o registro anterior', async () => {
    const { repo, storage } = fixture()
    const previous = await repo.save(input, null)
    storage.setItem = () => { throw new Error('quota') }
    await expect(repo.save({ ...input, payload: { km: 100 } }, 1)).rejects.toThrow(/quota/)
    expect(await repo.get('a', '1')).toEqual(previous)
  })
  it('não altera tentativas online nem chaves offline existentes', async () => {
    const { repo, entries } = fixture()
    entries.set('tranziran:checklist-envio:v1:a', 'tentativa')
    entries.set('offline', 'dados')
    await repo.save(input, null)
    await repo.remove('a', '1', 1)
    expect(Array.from(entries.values())).toEqual(['tentativa', 'dados'])
  })
  it.each([new Blob(['foto']), new Map(), new Set(), new Date(), undefined, NaN])('rejeita conteúdo não JSON (%s)', async (value) => {
    const { repo } = fixture()
    await expect(repo.save({ ...input, payload: { value } as unknown as DraftPayload }, null)).rejects.toThrow(/serializáveis/)
  })
  it('rejeita referência circular sem gravar', async () => {
    const { repo } = fixture()
    const payload: DraftPayload = {}
    payload.self = payload
    await expect(repo.save({ ...input, payload }, null)).rejects.toThrow(/serializáveis/)
    expect(await repo.get('a', '1')).toBeNull()
  })
})
