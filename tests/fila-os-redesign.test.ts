import { describe, expect, it } from 'vitest'

import { proximaAcaoOS } from '../src/lib/fila-os'

describe('próxima ação explícita na fila de OS', () => {
  it.each([
    ['aberta', 'Iniciar tratamento'],
    ['triagem', 'Iniciar tratamento'],
    ['em_execucao', 'Registrar resolução'],
    ['aguardando_peca', 'Retomar tratamento'],
    ['aguardando_terceiro', 'Retomar tratamento'],
    ['aguardando_validacao', 'Validar resolução'],
    ['resolvida', 'Concluir OS'],
    ['concluida', null],
    ['cancelada', null],
  ] as const)('mapeia %s para %s', (status, expected) => {
    expect(proximaAcaoOS(status)).toBe(expected)
  })
})
