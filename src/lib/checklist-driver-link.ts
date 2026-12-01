export type ActiveVehicleDriverLink = {
  id: string
  motoristaId: string
}

export type VehicleDriverLinkGateway = {
  findActive: (vehicleId: string) => Promise<ActiveVehicleDriverLink | null>
  closeActive: (vehicleId: string, endDate: string) => Promise<void>
  createActive: (input: {
    vehicleId: string
    driverId: string
    startDate: string
  }) => Promise<void>
}

export async function synchronizeVehicleDriverLink(
  gateway: VehicleDriverLinkGateway,
  input: {
    vehicleId: string
    driverId: string
    date: string
  }
): Promise<'unchanged' | 'updated'> {
  const current = await gateway.findActive(input.vehicleId)

  if (current?.motoristaId === input.driverId) {
    return 'unchanged'
  }

  await gateway.closeActive(input.vehicleId, input.date)
  await gateway.createActive({
    vehicleId: input.vehicleId,
    driverId: input.driverId,
    startDate: input.date,
  })

  return 'updated'
}
