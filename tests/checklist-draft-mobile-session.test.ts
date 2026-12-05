import { describe, expect, it } from 'vitest'
import { createLocalChecklistDraftRepository } from '../src/lib/checklist-drafts/local-storage'
import { assertNoProtectedDraft, createMobileDraftSession, initialMobileDraft, pendingMobileDraft, protectedMobilePayload, rolledBackMobilePayload } from '../src/lib/checklist-drafts/mobile-session'
import { decodeMobileDraftSnapshot } from '../src/lib/checklist-drafts/mobile-snapshot'
import type { MobileDraftHeader } from '../src/lib/checklist-drafts/mobile-snapshot'
import type { FinalizarChecklistInput } from '../src/lib/actions/checklists'

const header: MobileDraftHeader = { vehicleId: 'v', driverId: 'm', profileId: 'p', profileCode: 'carreta_p4', contextId: 'c', templateVersionId: 't', nature: 'periodico', km: 0, kmOrigin: 'nao_aplica', kmReadingId: null, kmReason: '', startedAt: '2026-12-05T12:00:00.000Z' }
const input: FinalizarChecklistInput = { checklist_id: 'id', veiculo_id: 'v', motorista_id: 'm', checklist_perfil_id: 'p', contexto_id: 'c', template_version_id: 't', tipo: 'periodico', km: 0, km_origem: 'nao_aplica', respostas: [{ item_id: 'i', resposta: 'ok' }] }
const payload = () => initialMobileDraft(header, ['i'])
async function setup() {
  const values = new Map<string, string>()
  const storage = { get length() { return values.size }, key: (i: number) => [...values.keys()][i] ?? null, getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v) }, removeItem: (k: string) => { values.delete(k) } }
  const repo = createLocalChecklistDraftRepository(storage)
  const draft = await repo.save({ userId: 'u', id: 'id', payload: payload() }, null)
  return { repo, draft, session: createMobileDraftSession(() => repo, draft), storage }
}

describe('ciclo persistente do rascunho mobile', () => {
  it('cria estado inicial com todos os itens editáveis e mantém km P4', () => {
    const state = decodeMobileDraftSnapshot(payload())
    expect(state.answers).toEqual([['i', { resposta: null, observacao: '', fotos: [] }]])
    expect(state.km).toBe(0)
  })
  it('inicia checklist-base na etapa das fotografias', () => {
    expect(decodeMobileDraftSnapshot(initialMobileDraft({ ...header, nature: 'inicial' }, ['i'])).basePhotosCompleted).toBe(false)
  })
  it('grava respostas em ordem de revisão sem sobrescrever a mais recente', async () => {
    const { repo, session } = await setup()
    await Promise.all([session.saveEditing({ ...payload(), observations: 'primeira' }), session.saveEditing({ ...payload(), observations: 'segunda' })])
    const saved = await repo.get('u', 'id')
    expect(saved?.revision).toBe(3)
    expect(saved?.payload.observations).toBe('segunda')
  })
  it('não aumenta revisão quando o conteúdo é idêntico', async () => {
    const { repo, session } = await setup()
    await session.saveEditing(payload())
    expect((await repo.get('u', 'id'))?.revision).toBe(1)
  })
  it('protege o envio com o payload exato antes da rede e permite reabrir após fechar', async () => {
    const { session, storage } = await setup()
    const pending = await session.begin(payload(), { ...input, observacoes_gerais: undefined })
    const reopened = await createLocalChecklistDraftRepository(storage).get('u', 'id')
    expect(reopened).toEqual(pending)
    expect(pendingMobileDraft(reopened!)).toEqual(input)
    expect(reopened?.payload.phase).toBe('submitting')
  })
  it('não permite iniciar outra operação enquanto houver envio protegido', async () => {
    const { repo, session } = await setup()
    await session.begin(payload(), input)
    await expect(assertNoProtectedDraft(repo, 'u')).rejects.toThrow()
    await expect(assertNoProtectedDraft(repo, 'outro')).resolves.toBeUndefined()
  })
  it('não transforma tentativa pendente em edição por autosave tardio', async () => {
    const { repo, session } = await setup()
    const pending = await session.begin(payload(), input)
    await session.saveEditing({ ...payload(), observations: 'atrasada' })
    expect(await repo.get('u', 'id')).toEqual(pending)
  })
  it('não envia com identificador ou veículo divergente', async () => {
    const { draft } = await setup()
    expect(() => protectedMobilePayload(draft, payload(), { ...input, checklist_id: 'outro' })).toThrow()
    expect(() => protectedMobilePayload(draft, payload(), { ...input, veiculo_id: 'outro' })).toThrow()
  })
  it('bloqueia registro em edição como envio', async () => {
    const { draft } = await setup()
    expect(() => pendingMobileDraft(draft)).toThrow()
  })
  it('preserva registro ao falhar a gravação antes de enviar', async () => {
    const { repo, draft } = await setup()
    const failing = { ...repo, save: async () => { throw new Error('quota') } }
    const session = createMobileDraftSession(() => failing, draft)
    await expect(session.begin(payload(), input)).rejects.toThrow('quota')
    expect(await repo.get('u', 'id')).toEqual(draft)
  })
  it('bloqueia gravação de uma revisão desatualizada antes de enviar', async () => {
    const { repo, draft, session } = await setup()
    await repo.save({ ...draft, payload: { ...payload(), observations: 'outra aba' } }, draft.revision)
    await expect(session.begin(payload(), input)).rejects.toThrow()
    expect((await repo.get('u', 'id'))?.payload.observations).toBe('outra aba')
  })
  it('só remove rascunho após confirmação e impede recriação por autosave', async () => {
    const { repo, session } = await setup()
    await session.begin(payload(), input)
    await session.confirmed()
    await session.saveEditing(payload())
    expect(await repo.get('u', 'id')).toBeNull()
  })
  it('não remove rascunho em edição pela função de confirmação', async () => {
    const { repo, session } = await setup()
    await expect(session.confirmed()).rejects.toThrow()
    expect(await repo.get('u', 'id')).not.toBeNull()
  })
  it('rollback preserva resposta e observação, mas limpa referências removidas pelo servidor', async () => {
    const { draft, session, repo } = await setup()
    const photo = { storage_path: 'v/foto.jpg', nome_original: 'foto.jpg', tamanho_bytes: 100, mime_type: 'image/jpeg' }
    const filled = { ...payload(), answers: [['i', { resposta: 'nao_ok', observacao: 'avaria', fotos: [photo], defeito_ids: ['d'] }]], observations: 'anotação', reviewing: true }
    const pending = await session.begin(filled, input)
    expect(decodeMobileDraftSnapshot(rolledBackMobilePayload(pending)).answers[0][1]).toEqual({ resposta: 'nao_ok', observacao: 'avaria', fotos: [], defeito_ids: ['d'] })
    await session.rolledBack()
    const saved = await repo.get('u', 'id')
    expect(saved?.id).toBe(draft.id)
    expect(saved?.payload.phase).toBe('editing')
    expect(saved?.payload.observations).toBe('anotação')
    expect(saved?.payload.reviewing).toBe(false)
  })
  it('falha ao remover confirmação não reabre edição', async () => {
    const { repo, draft } = await setup()
    const session = createMobileDraftSession(() => ({ ...repo, remove: async () => { throw new Error('storage') } }), draft)
    await session.begin(payload(), input)
    await expect(session.confirmed()).rejects.toThrow()
    await session.saveEditing(payload())
    expect((await repo.get('u', 'id'))?.payload.phase).toBe('submitting')
  })
})
