'use server'

import { createClient } from '@/lib/supabase/server'
import { listarVeiculosChecklistAutorizados } from '@/lib/actions/checklist-profile-access'
import { dividirIdsVeiculos } from '@/lib/dividir-ids-veiculos'
import {
  filterDriversForVehicleScope,
  suggestedDriverId,
  type MobileDriverLink,
  type MobileDriverOption,
} from '@/lib/mobile-driver-selection'

export async function carregarOpcoesChecklistMobile(perfilCodigo: string) {
  const veiculos = await listarVeiculosChecklistAutorizados(perfilCodigo)
  if (veiculos.length === 0) {
    return { veiculos: [], motoristas: [] }
  }

  const supabase = await createClient()
  const companyIds = [...new Set(veiculos.map((veiculo) => veiculo.empresa_id))]
  const vehicleIds = veiculos.map((veiculo) => veiculo.id)

  const [driversResult, linksResults] = await Promise.all([
    supabase
      .from('motoristas')
      .select('id, nome, matricula, empresa_id, unidade_id')
      .eq('status', 'ativo')
      .in('empresa_id', companyIds)
      .order('nome'),
    Promise.all(dividirIdsVeiculos(vehicleIds).map((ids) =>
      supabase
        .from('veiculo_motorista_vinculos')
        .select('veiculo_id, motorista_id')
        .eq('ativo', true)
        .in('veiculo_id', ids)
        .order('data_inicio', { ascending: false })
    )),
  ])

  if (driversResult.error) {
    throw new Error(`Erro ao carregar motoristas ativos: ${driversResult.error.message}`)
  }
  const falhaVinculos = linksResults.find((resultado) => resultado.error)?.error
  if (falhaVinculos) {
    throw new Error(`Erro ao carregar sugestoes de motorista: ${falhaVinculos.message}`)
  }

  const motoristas = filterDriversForVehicleScope(
    (driversResult.data ?? []) as MobileDriverOption[],
    veiculos
  )
  const links = linksResults.flatMap((resultado) => resultado.data ?? []) as MobileDriverLink[]
  const driverIds = motoristas.map((motorista) => motorista.id)

  return {
    motoristas: motoristas.map(({ id, nome, matricula }) => ({
      id,
      nome,
      matricula,
    })),
    veiculos: veiculos.map((veiculo) => ({
      ...veiculo,
      motorista_sugerido_id: suggestedDriverId(veiculo.id, links, driverIds),
    })),
  }
}
