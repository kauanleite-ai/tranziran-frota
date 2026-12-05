import { describe, expect, it } from 'vitest'
import {
  CorruptedChecklistAttemptError,
  clearChecklistAttempt,
  freezeChecklistAttempt,
  readChecklistAttempt,
} from '@/lib/checklist-submission-attempt'
import type { FinalizarChecklistInput } from '@/lib/actions/checklists'

const fixture: FinalizarChecklistInput = {
  checklist_id: '10000000-0000-4000-8000-000000000001',
  veiculo_id: '10000000-0000-4000-8000-000000000002',
  template_version_id: '10000000-0000-4000-8000-000000000003',
  tipo: 'operacional',
  respostas: [],
}

function sessionStorageFixture() {
  const entries = new Map<string, string>()
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
}

describe('identidade da finalização online', () => {
  it('recupera o ID e o mesmo payload após recarga ou perda da resposta', () => {
    const storage = sessionStorageFixture()
    freezeChecklistAttempt(storage, 'coordenador', fixture)
    expect(readChecklistAttempt(storage, 'coordenador')).toEqual(fixture)
    expect(freezeChecklistAttempt(storage, 'coordenador', { ...fixture, km: 22 })).toEqual(fixture)
    expect(readChecklistAttempt(storage, 'outra-conta')).toBeNull()
  })

  it('protege a tentativa sem resposta e admite uma nova inspeção após confirmar', () => {
    const storage = sessionStorageFixture()
    const nova = { ...fixture, checklist_id: '10000000-0000-4000-8000-000000000004' }
    freezeChecklistAttempt(storage, 'coordenador', fixture)
    expect(() => freezeChecklistAttempt(storage, 'coordenador', nova)).toThrow(/anterior/)
    clearChecklistAttempt(storage, 'coordenador', nova.checklist_id)
    expect(readChecklistAttempt(storage, 'coordenador')).toEqual(fixture)
    clearChecklistAttempt(storage, 'coordenador', fixture.checklist_id!)
    expect(freezeChecklistAttempt(storage, 'coordenador', nova)).toEqual(nova)
  })
})

describe('proteção de tentativa armazenada', () => {
  const key = 'tranziran:checklist-envio:v1:coordenador'
  it.each([
    '', '{', 'null', '[]', '{}',
    JSON.stringify({ ...fixture, checklist_id: null }),
    JSON.stringify({ ...fixture, veiculo_id: '' }),
    JSON.stringify({ ...fixture, template_version_id: 7 }),
    JSON.stringify({ ...fixture, tipo: 'invalido' }),
    JSON.stringify({ ...fixture, respostas: [null] }),
    JSON.stringify({ ...fixture, respostas: [{ item_id: 'item', resposta: 'invalida' }] }),
  ])('preserva registro inválido e impede sobrescrita ou limpeza (%s)', raw => {
    const storage = sessionStorageFixture()
    storage.setItem(key, raw)
    expect(() => readChecklistAttempt(storage, 'coordenador')).toThrow(CorruptedChecklistAttemptError)
    expect(() => freezeChecklistAttempt(storage, 'coordenador', fixture)).toThrow(CorruptedChecklistAttemptError)
    expect(() => clearChecklistAttempt(storage, 'coordenador', fixture.checklist_id!)).toThrow(CorruptedChecklistAttemptError)
    expect(storage.getItem(key)).toBe(raw)
  })

  it('isola a tentativa inválida por usuário sem impedir outro usuário', () => {
    const storage = sessionStorageFixture()
    storage.setItem(key, '{')
    freezeChecklistAttempt(storage, 'outra-conta', fixture)
    expect(readChecklistAttempt(storage, 'outra-conta')).toEqual(fixture)
    expect(storage.getItem(key)).toBe('{')
  })

  it('distingue falha de leitura de ausência de tentativa', () => {
    const storage = { ...sessionStorageFixture(), getItem: () => { throw new Error('storage indisponível') } }
    expect(() => freezeChecklistAttempt(storage, 'coordenador', fixture)).toThrow('storage indisponível')
  })

  it('preserva resposta nula e dados legados válidos', () => {
    const storage = sessionStorageFixture()
    const valid: FinalizarChecklistInput = { ...fixture, tipo: 'retorno', respostas: [{ item_id: 'item', resposta: null }] }
    freezeChecklistAttempt(storage, 'coordenador', valid)
    expect(readChecklistAttempt(storage, 'coordenador')).toEqual(valid)
  })
})
