import { describe, expect, it } from 'vitest'
import { createLocalChecklistDraftRepository } from '../src/lib/checklist-drafts/local-storage'
import { assertMobileDraftResume, decodeMobileDraftSnapshot, encodeMobileDraftSnapshot, restoreMobileWizardState, type MobileDraftHeader, type MobileWizardDraftState } from '../src/lib/checklist-drafts/mobile-snapshot'
import type { RespostaEmEdicao } from '../src/components/checklists/ItemLinha'
import type { AvariasVisuaisEstado } from '../src/lib/checklist-avarias'

const header: MobileDraftHeader = { vehicleId: 'v', driverId: 'm', profileId: 'p', profileCode: 'carreta_p4', contextId: 'c', templateVersionId: 't', nature: 'inicial', km: 0, kmOrigin: 'nao_aplica', kmReadingId: null, kmReason: '', startedAt: '2026-12-05T12:00:00.000Z' }
const photo = { storage_path: 'v/p4/foto.jpg', nome_original: 'foto.jpg', tamanho_bytes: 2048, mime_type: 'image/jpeg' }
const answer: RespostaEmEdicao = { resposta: 'nao_ok', observacao: 'Pneu danificado', fotos: [photo], defeito_ids: ['d'], pneus: [{ localId: 'l', lado: 'E', eixo: '1', posicao: 'externo', defeito_ids: ['d'] }], defeitos_obrigatorios: true, detalhamento_incompleto: false }
const damage: AvariasVisuaisEstado = { modo: 'com_avarias', avarias: [{ local_id: 'a', zona_codigo: 'dianteira', zona_nome: 'Dianteira', tipo_avaria: 'risco', descricao: 'Risco', fotos: [photo] }] }
function state(): MobileWizardDraftState {
  return { categoryIndex: 1, reviewing: true, basePhotosCompleted: true, observations: 'Inspeção em andamento', answers: new Map([['i', answer], ['j', { resposta: null, observacao: '', fotos: [] }]]), selectedValidations: new Set(['os|item|defeito|{}']), basePhotos: { slot: [photo] }, damage }
}
const snapshot = () => encodeMobileDraftSnapshot(header, state())
const current = { userId: 'u', allowedVehicleIds: ['v'], allowedDriverIds: ['m'], profileId: 'p', profileCode: 'carreta_p4', templateVersionId: 't', contextId: 'c', nature: 'inicial' as const, categoryCount: 2, editableItemIds: ['i', 'j'], validationKeys: ['os|item|defeito|{}'] }
const draft = () => ({ version: 1 as const, id: 'attempt-id', userId: 'u', revision: 1, updatedAt: header.startedAt, payload: snapshot() })

describe('snapshot do checklist mobile em edição', () => {
  it('converte Map e Set sem perder respostas, pneus, avarias, fotos-base ou etapa', () => {
    const restored = restoreMobileWizardState(decodeMobileDraftSnapshot(snapshot()))
    expect(restored).toEqual(state())
  })
  it('mantém o marcador zero e a origem do hodômetro P4', () => {
    expect(decodeMobileDraftSnapshot(snapshot()).km).toBe(0)
    expect(decodeMobileDraftSnapshot(snapshot()).kmOrigin).toBe('nao_aplica')
  })
  it('preserva identidade e revisão ao gravar e reabrir pelo repositório existente', async () => {
    const data = new Map<string, string>()
    const storage = { get length() { return data.size }, key: (index: number) => [...data.keys()][index] ?? null, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => { data.delete(key) } }
    const saved = await createLocalChecklistDraftRepository(storage).save(draft(), null)
    const reopened = await createLocalChecklistDraftRepository(storage).get('u', 'attempt-id')
    expect(reopened).toEqual(saved)
    expect(restoreMobileWizardState(assertMobileDraftResume(saved, current))).toEqual(state())
  })
  it('omite apenas os campos opcionais indefinidos da resposta', () => {
    const input = state()
    input.answers = new Map([['i', { ...answer, pneus: undefined }]])
    const decoded = decodeMobileDraftSnapshot(encodeMobileDraftSnapshot(header, input))
    expect(Object.hasOwn(decoded.answers[0][1], 'pneus')).toBe(false)
    expect(decoded.answers[0][1].fotos).toEqual([photo])
  })
  it('rejeita campos de resposta desconhecidos em vez de descartá-los', () => {
    const input = state()
    const incompatible = { ...answer, novo_campo: 'evidência' }
    input.answers = new Map([['i', incompatible]])
    expect(() => encodeMobileDraftSnapshot(header, input)).toThrow()
  })
  it('rejeita versão desconhecida', () => { expect(() => decodeMobileDraftSnapshot({ ...snapshot(), snapshotVersion: 2 })).toThrow() })
  it('não abre tentativa em envio como edição', () => { expect(() => decodeMobileDraftSnapshot({ ...snapshot(), phase: 'submitting' })).toThrow() })
  it('rejeita P4 com hodômetro indevido', () => { expect(() => decodeMobileDraftSnapshot({ ...snapshot(), km: 123 })).toThrow() })
  it('rejeita duas respostas para o mesmo item', () => { expect(() => decodeMobileDraftSnapshot({ ...snapshot(), answers: [['i', answer], ['i', answer]] })).toThrow() })
  it('rejeita referência fotográfica inválida', () => { expect(() => decodeMobileDraftSnapshot({ ...snapshot(), basePhotos: { slot: [{ ...photo, storage_path: '' }] } })).toThrow() })
  it('rejeita avaria inválida', () => { expect(() => decodeMobileDraftSnapshot({ ...snapshot(), damage: { ...damage, avarias: [{ ...damage.avarias[0], zona_codigo: 'inexistente' }] } })).toThrow() })
  it('bloqueia usuário, veículo ou motorista sem acesso atual', () => {
    for (const changed of [{ userId: 'outro' }, { allowedVehicleIds: [] }, { allowedDriverIds: [] }]) expect(() => assertMobileDraftResume(draft(), { ...current, ...changed })).toThrow()
  })
  it('bloqueia perfil, versão, contexto ou natureza diferentes', () => {
    for (const changed of [{ profileId: 'outro' }, { profileCode: 'cavalo' }, { templateVersionId: 'nova' }, { contextId: 'novo' }, { nature: 'periodico' as const }]) expect(() => assertMobileDraftResume(draft(), { ...current, ...changed })).toThrow()
  })
  it('bloqueia categoria ou itens que deixaram de existir', () => {
    for (const changed of [{ categoryCount: 1 }, { editableItemIds: ['i'] }, { editableItemIds: ['i', 'k'] }]) expect(() => assertMobileDraftResume(draft(), { ...current, ...changed })).toThrow()
  })
  it('não reaplica validação de uma OS que deixou de estar disponível', () => { expect(() => assertMobileDraftResume(draft(), { ...current, validationKeys: [] })).toThrow() })
})
