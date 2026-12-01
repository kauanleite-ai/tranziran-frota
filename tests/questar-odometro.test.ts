import { describe, it, expect } from 'vitest'
import { normalizePlate, parseQuestarMileage, parseQuestarDate, isFreshReading, isSafeMileageUpdate } from '../src/lib/telemetria/questar-odometro'

describe('Questar: quilometragem e placa', () => {
  it('normaliza a placa e converte metros apenas quando unidade confirmada', () => {
    const raw = { license_nmbr: 'SRV-3B87', vehicle_id: 1895176, last_mileage: 2500000000, last_position_time: '2026-11-14T09:00:00-03:00' }
    expect(parseQuestarMileage(raw, 'meters')?.km).toBe(2500000)
    expect(parseQuestarMileage(raw, 'km')).toBeNull()
    expect(normalizePlate('srv-3b87')).toBe('SRV3B87')
  })
  it('decodifica URL encoding do fornecedor e normaliza KM, milhas e metros', () => {
    const raw = {
      license_nmbr: 'SRV3B62', vehicle_id: '1895176', last_mileage: '149855.33',
      last_position_time: '2026-11-14T14%3A56%3A10',
    }
    expect(parseQuestarMileage(raw, 'km', '+00:00')?.km).toBe(149855)
    expect(parseQuestarMileage(raw, 'miles', '+00:00')?.km).toBe(Math.round(149855.33 * 1.609344))
    expect(parseQuestarDate(raw.last_position_time, '+00:00')).toBe('2026-11-14T14:56:10.000Z')
    expect(parseQuestarDate('2026-11-14T14%3A56%3A10')).toBeNull()
    expect(parseQuestarDate('2026-11-14T14%ZZ%3A10', '+00:00')).toBeNull()
  })
  it('rejeita datas sem fuso e requer offset explícito', () => {
    expect(parseQuestarDate('2026-11-14 09:00:00')).toBeNull()
    expect(parseQuestarDate('2026-11-14 09:00:00', '-03:00')).toBe('2026-11-14T12:00:00.000Z')
  })
  it('recusa dados antigos, futuros e regressivos', () => {
    const now = Date.parse('2026-11-14T12:00:00Z')
    expect(isFreshReading('2026-11-14T11:00:00Z', now, 48)).toBe(true)
    expect(isFreshReading('2026-11-10T12:00:00Z', now, 48)).toBe(false)
    expect(isFreshReading('2026-11-15T12:00:00Z', now, 48)).toBe(false)
    expect(isSafeMileageUpdate(584320, 584319)).toBe(false)
  })
})
