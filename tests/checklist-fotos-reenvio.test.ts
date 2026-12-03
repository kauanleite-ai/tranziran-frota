import { describe, expect, it } from 'vitest'
import { semFotosDaTentativa } from '../src/lib/checklist-finalization-result'

describe('reenvio após reversão definitiva', () => {
  it('descarta fotos da tentativa sem perder reprovação, defeito ou observação', () => {
    const resposta = { resposta: 'nao_ok', defeitos: ['pneu'], observacao: 'Desgaste', fotos: [{ storage_path: 'foto-removida.jpg' }] }

    expect(semFotosDaTentativa(resposta)).toEqual({ ...resposta, fotos: [] })
    expect(resposta.fotos).toHaveLength(1)
  })
})
