import { describe, expect, it } from 'vitest'
import { dividirIdsVeiculos } from '../src/lib/dividir-ids-veiculos'

describe('consultas mobile por escopo de veiculos', () => {
  it('distribui 556 UUIDs em lotes pequenos sem perder nenhum', () => {
    const ids = Array.from({ length: 556 }, (_, index) => `veiculo-${index}`)
    const lotes = dividirIdsVeiculos(ids)
    expect(lotes.length).toBe(8)
    expect(lotes.every((lote) => lote.length <= 75)).toBe(true)
    expect(lotes.flat()).toEqual(ids)
  })
  it('remove identificadores duplicados sem ampliar o escopo', () => {
    expect(dividirIdsVeiculos(['abc', 'abc', 'def'])).toEqual([['abc', 'def']])
  })
  it('nao faz requisicoes quando nao existe veiculo autorizado', () => {
    expect(dividirIdsVeiculos([])).toEqual([])
  })
})
