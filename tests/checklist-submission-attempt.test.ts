import { describe, expect, it } from 'vitest'
import {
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
