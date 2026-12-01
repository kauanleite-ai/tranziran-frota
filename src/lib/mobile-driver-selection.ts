export type MobileDriverOption = {
  id: string
  nome: string
  matricula: string
  empresa_id: string
  unidade_id: string | null
}

export type MobileVehicleScope = {
  id: string
  empresa_id: string
  unidade_id: string | null
}

export type MobileDriverLink = {
  veiculo_id: string
  motorista_id: string
}

function normalizeSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR')
}

export function filterDriversForVehicleScope<Driver extends MobileDriverOption>(
  drivers: Driver[],
  vehicles: MobileVehicleScope[]
): Driver[] {
  return drivers.filter((driver) =>
    vehicles.some(
      (vehicle) =>
        vehicle.empresa_id === driver.empresa_id &&
        (vehicle.unidade_id === null || vehicle.unidade_id === driver.unidade_id)
    )
  )
}

export function searchMobileDrivers<Driver extends Pick<MobileDriverOption, 'nome' | 'matricula'>>(
  drivers: Driver[],
  search: string
): Driver[] {
  const term = normalizeSearch(search)
  if (!term) return drivers

  return drivers.filter((driver) =>
    normalizeSearch(driver.nome).includes(term) ||
    normalizeSearch(driver.matricula).includes(term)
  )
}

export function suggestedDriverId(
  vehicleId: string,
  links: MobileDriverLink[],
  availableDriverIds: Iterable<string>
): string | null {
  const available = new Set(availableDriverIds)
  const link = links.find((item) => item.veiculo_id === vehicleId)
  return link && available.has(link.motorista_id) ? link.motorista_id : null
}
