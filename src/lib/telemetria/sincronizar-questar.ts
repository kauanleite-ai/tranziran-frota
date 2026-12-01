import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchQuestarVehicles, loadQuestarSettings } from './questar-client'
import { isFreshReading, isSafeMileageUpdate, normalizePlate, parseQuestarMileage, type QuestMileage } from './questar-odometro'

type FleetVehicle = {
  id: string; placa: string; km_atual: number | null; telemetria_id: string | null;
  telemetria_provider: string | null; checklist_perfil_id: string | null
}

type Summary = {
  totalQuestar: number
  candidatos: number
  semCorrespondencia: number
  placasAmbiguas: number
  leiturasInvalidas: number
  regressivos: number
  veiculosSinAtualizacao: number
  gravados: number
  unidadeConfirmada: boolean
  amostra: Array<{ placa: string; valorOriginal: number | string | null; km: number | null; data: string | null; motivo: string }>
}

type Candidate = { fleet: FleetVehicle; measurement: QuestMileage }

async function fleetVehicles(admin: ReturnType<typeof createAdminClient>) {
  const result: FleetVehicle[] = []
  for (let offset = 0; offset < 10_000; offset += 500) {
    const { data, error } = await admin.from('veiculos')
      .select('id,placa,km_atual,telemetria_id,telemetria_provider,checklist_perfil_id')
      .eq('status', 'ativo').range(offset, offset + 499)
    if (error) throw new Error(`Falha ao consultar frota: ${error.message}`)
    const page = (data ?? []) as FleetVehicle[]
    result.push(...page)
    if (page.length < 500) return result
  }
  throw new Error('Limite de paginação da frota excedido; sincronização suspensa.')
}

function previewRow(raw: Record<string, unknown>, km: number | null, reason: string) {
  return {
    placa: normalizePlate(raw.license_nmbr ?? raw.license_number),
    valorOriginal: typeof raw.last_mileage === 'number' || typeof raw.last_mileage === 'string' ? raw.last_mileage : null,
    km,
    data: typeof raw.last_position_time === 'string' ? raw.last_position_time :
      typeof raw.last_communication_time === 'string' ? raw.last_communication_time : null,
    motivo: reason,
  }
}

export async function syncQuestarOdometer(dryRun = true): Promise<Summary> {
  const config = loadQuestarSettings()
  if (!dryRun && !config.unit) {
    throw new Error('Sincronização bloqueada: confirme QUESTAR_MILEAGE_UNIT=km ou meters no servidor antes da primeira gravação.')
  }
  const rawVehicles = await fetchQuestarVehicles(config)
  const admin = createAdminClient()
  const fleet = await fleetVehicles(admin)
  const { data: perfilP4, error: erroPerfilP4 } = await admin.from('checklist_perfis')
    .select('id').eq('codigo', 'carreta_p4').limit(1).maybeSingle()
  if (erroPerfilP4) throw new Error(`Falha ao consultar perfil P4: ${erroPerfilP4.message}`)
  const frotaComHodometro = fleet.filter((v) => v.checklist_perfil_id !== perfilP4?.id)
  const byPlate = new Map<string, FleetVehicle[]>()
  for (const vehicle of frotaComHodometro) {
    const key = normalizePlate(vehicle.placa)
    byPlate.set(key, [...(byPlate.get(key) ?? []), vehicle])
  }

  const summary: Summary = {
    totalQuestar: rawVehicles.length, candidatos: 0, semCorrespondencia: 0,
    placasAmbiguas: 0, leiturasInvalidas: 0, regressivos: 0,
    veiculosSinAtualizacao: 0, gravados: 0, unidadeConfirmada: Boolean(config.unit), amostra: [],
  }
  const candidateByVehicle = new Map<string, Candidate>()
  const rejected = new Set<string>()
  const byExternal = new Map<string, string>()
  for (const raw of rawVehicles) {
    const plate = normalizePlate(raw.license_nmbr ?? raw.license_number)
    const matches = byPlate.get(plate) ?? []
    if (matches.length === 0) { summary.semCorrespondencia++; continue }
    if (matches.length !== 1) { summary.placasAmbiguas++; continue }
    const fleetVehicle = matches[0]
    const external = String(raw.vehicle_id ?? '').trim()
    const reason = !config.unit ? 'unidade_pendente' : ''
    const measurement = config.unit ? parseQuestarMileage(raw, config.unit, config.timeOffset) : null
    if (summary.amostra.length < 12) summary.amostra.push(previewRow(raw, measurement?.km ?? null, reason || (measurement ? 'candidato' : 'leitura_invalida')))
    if (!config.unit) continue
    if (!measurement || !isFreshReading(measurement.capturadoEm, Date.now(), config.maxAgeHours)) {
      summary.leiturasInvalidas++; continue
    }
    const otherVehicleId = byExternal.get(external)
    if (otherVehicleId || candidateByVehicle.has(fleetVehicle.id)) {
      rejected.add(fleetVehicle.id)
      if (otherVehicleId) rejected.add(otherVehicleId)
      summary.placasAmbiguas++
      continue
    }
    byExternal.set(external, fleetVehicle.id)
    if ((fleetVehicle.telemetria_provider && fleetVehicle.telemetria_provider !== 'questar') ||
        (fleetVehicle.telemetria_id && fleetVehicle.telemetria_id !== external)) {
      summary.placasAmbiguas++; continue
    }
    if (!isSafeMileageUpdate(fleetVehicle.km_atual, measurement.km)) {
      summary.regressivos++; continue
    }
    candidateByVehicle.set(fleetVehicle.id, { fleet: fleetVehicle, measurement })
  }
  for (const id of rejected) candidateByVehicle.delete(id)
  const candidates = [...candidateByVehicle.values()]
  summary.candidatos = candidates.length
  if (dryRun) return summary
  // Os segredos da Questar permanecem somente nas variáveis do servidor, nunca no banco.
  const { data: records, error: integrationsError } = await admin.from('integracoes_telemetria')
    .select('id,ativo').eq('provider', 'questar').limit(2)
  if (integrationsError) throw new Error(`Falha ao consultar integrações: ${integrationsError.message}`)
  if ((records ?? []).length > 1) throw new Error('Existem múltiplas integrações Questar; regularize antes de sincronizar.')
  if (records?.[0] && !records[0].ativo) throw new Error('A integração Questar está desativada no cadastro. Regularize antes da sincronização.')
  let integrationId = records?.[0]?.id as string | undefined
  if (!integrationId) {
    const created = await admin.from('integracoes_telemetria').insert({ nome: 'Questar / Traffilog', provider: 'questar', ativo: true }).select('id').single()
    if (created.error || !created.data) throw new Error(`Falha ao cadastrar integração: ${created.error?.message ?? 'sem retorno'}`)
    integrationId = created.data.id
  }
  try {
    // Lotes pequenos evitam saturar o PostgREST e permitem abortar em caso de falha.
    for (let index = 0; index < candidates.length; index += 5) {
      const batch = candidates.slice(index, index + 5)
      await Promise.all(batch.map(async ({ fleet: vehicle, measurement }) => {
        const newest = await admin.from('telemetria_odometro').select('km,capturado_em')
          .eq('veiculo_id', vehicle.id).order('capturado_em', { ascending: false }).limit(1).maybeSingle()
        if (newest.error) throw new Error(`Falha ao consultar hodômetro de ${measurement.placa}: ${newest.error.message}`)
        const previous = newest.data
        if (previous && (Date.parse(previous.capturado_em) >= Date.parse(measurement.capturadoEm) || previous.km > measurement.km)) {
          summary.veiculosSinAtualizacao++
          return
        }
        const link = await admin.from('telemetria_veiculos').upsert({
          veiculo_id: vehicle.id, integracao_id: integrationId!, telemetria_external_id: measurement.externalId, ativo: true,
        }, { onConflict: 'veiculo_id,integracao_id' })
        if (link.error) throw new Error(`Falha ao vincular ${measurement.placa}: ${link.error.message}`)
        const updated = await admin.from('veiculos').update({
          km_atual: measurement.km, telemetria_id: measurement.externalId, telemetria_provider: 'questar',
        }).eq('id', vehicle.id).or(`km_atual.is.null,km_atual.lte.${measurement.km}`).select('id')
        if (updated.error) throw new Error(`Falha ao atualizar ${measurement.placa}: ${updated.error.message}`)
        if (!updated.data?.length) throw new Error(`KM do veículo ${measurement.placa} foi alterado durante a sincronização; revisão necessária.`)
        // Caso a gravacao do historico falhe, uma proxima execucao consegue
        // completar a evidencia porque ela e verificada separadamente do veiculo.
        const inserted = await admin.from('telemetria_odometro').insert({
          veiculo_id: vehicle.id, km: measurement.km, fonte: 'questar', capturado_em: measurement.capturadoEm,
        })
        if (inserted.error) throw new Error(`Falha ao registrar KM de ${measurement.placa}: ${inserted.error.message}`)
        summary.gravados++
      }))
    }
    const log = await admin.from('telemetria_sync_logs').insert({ integracao_id: integrationId, status: 'sucesso', registros: summary.gravados })
    if (log.error) throw new Error(`Falha ao registrar log da sincronização: ${log.error.message}`)
    return summary
  } catch (error) {
    await admin.from('telemetria_sync_logs').insert({
      integracao_id: integrationId, status: 'erro', registros: summary.gravados,
      erro_mensagem: error instanceof Error ? error.message.slice(0, 300) : 'Falha inesperada',
    })
    throw error
  }
}
