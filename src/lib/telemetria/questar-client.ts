import 'server-only'
import { type MileageUnit, type RawQuestarVehicle } from './questar-odometro'

type RecordValue = Record<string, unknown>
const isObject = (v: unknown): v is RecordValue => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

export type QuestarSettings = {
  url: string
  login: string
  password: string
  unit: MileageUnit | null
  timeOffset?: string
  versionField: 'version' | 'version_id'
  maxAgeHours: number
}

export function loadQuestarSettings(): QuestarSettings {
  const url = process.env.QUESTAR_API_URL?.trim() ?? ''
  const login = process.env.QUESTAR_LOGIN?.trim() ?? ''
  const password = process.env.QUESTAR_PASSWORD ?? ''
  const rawUnit = process.env.QUESTAR_MILEAGE_UNIT?.trim().toLowerCase()
  const unit = rawUnit === 'km' || rawUnit === 'meters' || rawUnit === 'miles' ? rawUnit : null
  const maxAge = Number(process.env.QUESTAR_MAX_AGE_HOURS ?? 48)
  const versionField = process.env.QUESTAR_VERSION_FIELD?.trim() || 'version'
  if (versionField !== 'version' && versionField !== 'version_id') throw new Error('QUESTAR_VERSION_FIELD inválido.')
  if (!url || !login || !password) {
    throw new Error('Questar nao configurada: defina QUESTAR_API_URL, QUESTAR_LOGIN e QUESTAR_PASSWORD no servidor.')
  }
  let parsed: URL
  try { parsed = new URL(url) } catch { throw new Error('QUESTAR_API_URL invalida.') }
  if (parsed.protocol !== 'https:') throw new Error('QUESTAR_API_URL deve utilizar HTTPS.')
  if (!Number.isInteger(maxAge) || maxAge < 1 || maxAge > 168) throw new Error('QUESTAR_MAX_AGE_HOURS deve ser de 1 a 168.')
  const offset = process.env.QUESTAR_TIME_OFFSET?.trim() || undefined
  if (offset && !/^[+-](?:0\d|1\d|2[0-3]):[0-5]\d$/.test(offset)) throw new Error('QUESTAR_TIME_OFFSET invalido; use -03:00 ou +00:00 conforme a API.')
  return { url, login, password, unit, versionField, maxAgeHours: maxAge, timeOffset: offset }
}

function unpack(value: unknown): RecordValue {
  if (!isObject(value)) throw new Error('Questar retornou um payload inesperado.')
  if (isObject(value.response) && isObject(value.response.properties)) return value.response.properties
  return value
}

function getRows(record: RecordValue): RawQuestarVehicle[] {
  for (const key of ['data', 'result', 'action_data', 'vehicles']) {
    const candidate = record[key]
    if (Array.isArray(candidate)) return candidate.filter(isObject)
    if (isObject(candidate)) {
      const sub = getRows(candidate)
      if (sub.length) return sub
    }
  }
  return []
}

export async function fetchQuestarVehicles(config: QuestarSettings): Promise<RawQuestarVehicle[]> {
  let token = ''
  async function call(name: string, params: RecordValue, version?: number, signed = true) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20_000)
    try {
      // Mesmo contrato user_login v3/api_get_data v6 homologado no ERP de Bonificações.
      const response = await fetch(config.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ action: {
          name,
          ...(version === undefined ? {} : { [config.versionField]: version }),
          parameters: name === 'user_login' ? params : [params],
          ...(signed && token ? { session_token: token } : {}),
        } }),
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!response.ok) throw new Error(`Questar HTTP ${response.status}.`)
      const json = unpack(await response.json())
      if (String(json.action_value) !== '0') {
        throw new Error(`Questar recusou a operação ${name}. Verifique a configuração e os logs seguros do fornecedor.`)
      }
      return json
    } finally { clearTimeout(timeout) }
  }
  const loginResult = await call('user_login', { login_name: config.login, password: config.password }, undefined, false)
  token = String(loginResult.session_token ?? (isObject(loginResult.data) ? loginResult.data.session_token : '') ?? '')
  if (!token) throw new Error('Questar nao retornou session_token.')
  const data = await call('api_get_data', {}, 6)
  return getRows(data)
}
