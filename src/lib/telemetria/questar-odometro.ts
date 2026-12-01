/** Regras puras: não usa variáveis de ambiente, rede ou banco. */
export type RawQuestarVehicle = Record<string, unknown>
export type MileageUnit = 'km' | 'miles' | 'meters'
export type QuestMileage = {
  placa: string
  externalId: string
  km: number
  capturadoEm: string
  rawMileage: number
}

export function normalizePlate(value: unknown): string {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function numericValue(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  let text = value.trim()
  // A documentacao Traffilog informa que os valores de resposta podem vir URL-encoded.
  if (text.includes('%')) {
    try { text = decodeURIComponent(text) } catch { return null }
  }
  // Separadores de milhar/decimal com vírgula são ambíguos: não converter silenciosamente.
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null
  const num = Number(text)
  return Number.isFinite(num) ? num : null
}

/** Datas sem fuso só são aceitas quando o fuso operacional foi explicitamente configurado. */
export function parseQuestarDate(value: unknown, naiveTimeOffset?: string): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const millis = value < 1e11 ? value * 1000 : value
    const date = new Date(millis)
    return Number.isFinite(date.getTime()) ? date.toISOString() : null
  }
  if (typeof value !== 'string' || !value.trim()) return null
  let input = value.trim()
  // A API pode codificar ':' como '%3A'; sem decodificar, a data nao e reconhecida.
  if (input.includes('%')) {
    try { input = decodeURIComponent(input) } catch { return null }
  }
  input = input.replace(' ', 'T')
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(input)) {
    if (!naiveTimeOffset || !/^[+-](?:0\d|1\d|2[0-3]):[0-5]\d$/.test(naiveTimeOffset)) return null
    input += naiveTimeOffset
  } else if (!/(Z|[+-]\d{2}:\d{2})$/i.test(input)) return null
  const parsed = new Date(input)
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null
}

export function parseQuestarMileage(
  raw: RawQuestarVehicle,
  unit: MileageUnit,
  naiveTimeOffset?: string,
): QuestMileage | null {
  const placa = normalizePlate(raw.license_nmbr ?? raw.license_number)
  const externalId = String(raw.vehicle_id ?? '').trim()
  const rawMileage = numericValue(raw.last_mileage)
  const capturadoEm = parseQuestarDate(raw.last_position_time ?? raw.last_communication_time, naiveTimeOffset)
  if (!/^[A-Z0-9]{7}$/.test(placa) || !externalId || rawMileage === null || !capturadoEm) return null
  const km = Math.round(unit === 'meters' ? rawMileage / 1000 : unit === 'miles' ? rawMileage * 1.609344 : rawMileage)
  if (km < 0 || km > 2_147_483_647) return null
  return { placa, externalId, rawMileage, km, capturadoEm }
}

export function isFreshReading(capturedAt: string, now: number, maxAgeHours: number): boolean {
  const ms = Date.parse(capturedAt)
  return Number.isFinite(ms) && ms <= now + 10 * 60_000 && ms >= now - maxAgeHours * 60 * 60_000
}

/** Não aplica dado regressivo de telemetria sobre o hodômetro operacional. */
export function isSafeMileageUpdate(currentKm: number | null, incomingKm: number): boolean {
  return Number.isInteger(incomingKm) && incomingKm >= 0 && (currentKm === null || incomingKm >= currentKm)
}
