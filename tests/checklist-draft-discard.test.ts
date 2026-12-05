import { describe, expect, it } from 'vitest'
import { createLocalChecklistDraftRepository } from '../src/lib/checklist-drafts/local-storage'
import { discardEditingDraft, isEditingDraft } from '../src/lib/checklist-drafts/discard'

async function setup() {
  const entries = new Map<string, string>()
  const repo = createLocalChecklistDraftRepository({
    get length() { return entries.size },
    key: index => [...entries.keys()][index] ?? null,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, value) },
    removeItem: key => { entries.delete(key) },
  })
  const draft = await repo.save({ userId: 'u', id: '1', payload: { phase: 'editing', vehicleId: 'v' } }, null)
  return { repo, draft }
}

describe('descarte protegido do rascunho online', () => {
  it('descarta apenas o registro selecionado', async () => {
    const { repo, draft } = await setup()
    const other = await repo.save({ ...draft, id: '2' }, null)
    await discardEditingDraft(repo, 'u', draft, () => false)
    expect(await repo.get('u', '1')).toBeNull()
    expect(await repo.get('u', '2')).toEqual(other)
  })
  it('bloqueia outro usuário', async () => {
    const { repo, draft } = await setup()
    await expect(discardEditingDraft(repo, 'outro', draft, () => false)).rejects.toThrow()
    expect(await repo.get('u', '1')).toEqual(draft)
  })
  it('bloqueia revisão antiga', async () => {
    const { repo, draft } = await setup()
    const newer = await repo.save(draft, draft.revision)
    await expect(discardEditingDraft(repo, 'u', draft, () => false)).rejects.toThrow()
    expect(await repo.get('u', '1')).toEqual(newer)
  })
  it('bloqueia tentativa pendente', async () => {
    const { repo, draft } = await setup()
    await expect(discardEditingDraft(repo, 'u', draft, () => true)).rejects.toThrow()
    expect(await repo.get('u', '1')).toEqual(draft)
  })
  it('preserva registro quando verificar tentativa falha', async () => {
    const { repo, draft } = await setup()
    await expect(discardEditingDraft(repo, 'u', draft, () => { throw new Error('inválido') })).rejects.toThrow()
    expect(await repo.get('u', '1')).toEqual(draft)
  })
  it.each(['submitting', 'confirmed', 'unknown', null])('protege estado %s', async phase => {
    const { repo, draft } = await setup()
    const protectedDraft = await repo.save({ ...draft, payload: { ...draft.payload, phase } }, draft.revision)
    expect(isEditingDraft(protectedDraft)).toBe(false)
    await expect(discardEditingDraft(repo, 'u', protectedDraft, () => false)).rejects.toThrow()
    expect(await repo.get('u', '1')).toEqual(protectedDraft)
  })
  it('protege rascunho sem identificação de veículo', async () => {
    const { repo, draft } = await setup()
    expect(isEditingDraft({ ...draft, payload: { phase: 'editing' } })).toBe(false)
  })
})
