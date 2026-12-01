import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

import {
  filterDriversForVehicleScope,
  searchMobileDrivers,
  suggestedDriverId,
  type MobileDriverOption,
} from '../src/lib/mobile-driver-selection'

const driver = (
  id: string,
  nome: string,
  matricula: string,
  empresa_id = 'empresa-1',
  unidade_id: string | null = 'unidade-1'
): MobileDriverOption => ({ id, nome, matricula, empresa_id, unidade_id })

describe('seleção mobile de motorista', () => {
  const drivers = [
    driver('nelson', 'NELSON SANTOS DA CUNHA JUNIOR', '208326'),
    driver('maria', 'MARIA DA SILVA', '100200'),
  ]
  const vehicles = [{ id: 'v1', empresa_id: 'empresa-1', unidade_id: 'unidade-1' }]

  it('veículo sem vínculo continua recebendo todos os motoristas ativos do escopo', () => {
    expect(filterDriversForVehicleScope(drivers, vehicles)).toEqual(drivers)
    expect(suggestedDriverId('v1', [], drivers.map((item) => item.id))).toBeNull()
  })

  it('zero vínculos não interfere na origem da lista', () => {
    const optionsSource = readFileSync('src/lib/actions/mobile-checklist-options.ts', 'utf8')
    expect(optionsSource).toContain(".from('motoristas')")
    expect(optionsSource).toContain(".eq('status', 'ativo')")
    expect(optionsSource).not.toContain('motoristas!inner')
  })

  it('busca motorista por nome, ignorando acentos e caixa', () => {
    expect(searchMobileDrivers(drivers, 'nelson').map((item) => item.id)).toEqual(['nelson'])
    expect(searchMobileDrivers([driver('jose', 'JOSÉ ALVES', '9')], 'jose')).toHaveLength(1)
  })

  it('busca motorista por matrícula', () => {
    expect(searchMobileDrivers(drivers, '208326').map((item) => item.id)).toEqual(['nelson'])
  })

  it('101 motoristas ativos permanecem disponíveis sem vínculos', () => {
    const source = Array.from({ length: 101 }, (_, index) =>
      driver(`d-${index}`, `Motorista ${index}`, String(200000 + index))
    )
    expect(filterDriversForVehicleScope(source, vehicles)).toHaveLength(101)
  })

  it('vínculo existente apenas sugere e não limita a lista', () => {
    const scoped = filterDriversForVehicleScope(drivers, vehicles)
    expect(suggestedDriverId('v1', [{ veiculo_id: 'v1', motorista_id: 'nelson' }], scoped.map((item) => item.id))).toBe('nelson')
    expect(scoped).toHaveLength(2)
  })

  it('empresa e unidade fora do escopo não aparecem', () => {
    const mixed = [
      ...drivers,
      driver('outra-unidade', 'Outra Unidade', '3', 'empresa-1', 'unidade-2'),
      driver('outra-empresa', 'Outra Empresa', '4', 'empresa-2', 'unidade-1'),
    ]
    expect(filterDriversForVehicleScope(mixed, vehicles).map((item) => item.id)).toEqual(['nelson', 'maria'])
  })

  it('empresa e unidade precisam formar o mesmo par de escopo', () => {
    const multipleScopes = [
      { id: 'v1', empresa_id: 'empresa-1', unidade_id: 'unidade-1' },
      { id: 'v2', empresa_id: 'empresa-2', unidade_id: 'unidade-2' },
    ]
    const mixed = [
      driver('permitido-1', 'Permitido 1', '1', 'empresa-1', 'unidade-1'),
      driver('cruzado', 'Cruzado', '2', 'empresa-1', 'unidade-2'),
      driver('permitido-2', 'Permitido 2', '3', 'empresa-2', 'unidade-2'),
    ]

    expect(filterDriversForVehicleScope(mixed, multipleScopes).map((item) => item.id)).toEqual([
      'permitido-1',
      'permitido-2',
    ])
  })
})
