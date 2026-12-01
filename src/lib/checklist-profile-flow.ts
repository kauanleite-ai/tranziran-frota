export type AuthorizedChecklistProfile = {
  perfil_id: string
  perfil_codigo: string
  perfil_nome: string
  perfil_descricao: string | null
  perfil_ordem: number
  layout_mobile: string
  template_id: string
  template_codigo: string
  template_nome: string
}

export type ChecklistProfileVehicle = {
  id: string
  checklist_perfil_id: string | null
}

export type ChecklistProfileFlow =
  | { kind: 'blocked'; selected: null }
  | { kind: 'selector'; selected: null }
  | { kind: 'selected'; selected: AuthorizedChecklistProfile }

export function resolveChecklistProfileFlow(
  profiles: AuthorizedChecklistProfile[],
  requestedCode?: string
): ChecklistProfileFlow {
  if (profiles.length === 0) {
    return { kind: 'blocked', selected: null }
  }

  if (requestedCode) {
    const selected = profiles.find(
      (profile) => profile.perfil_codigo === requestedCode
    )

    if (!selected) {
      throw new Error('Usuario sem autorizacao para o perfil de checklist solicitado.')
    }

    return { kind: 'selected', selected }
  }

  if (profiles.length === 1) {
    return { kind: 'selected', selected: profiles[0] }
  }

  return { kind: 'selector', selected: null }
}

export function filterVehiclesByAuthorizedProfiles<
  Vehicle extends ChecklistProfileVehicle,
>(vehicles: Vehicle[], authorizedProfileIds: Iterable<string>): Vehicle[] {
  const allowed = new Set(authorizedProfileIds)

  return vehicles.filter(
    (vehicle) =>
      vehicle.checklist_perfil_id !== null &&
      allowed.has(vehicle.checklist_perfil_id)
  )
}
