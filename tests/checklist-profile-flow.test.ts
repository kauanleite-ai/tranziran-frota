import { describe, expect, it } from 'vitest'

import {
  filterVehiclesByAuthorizedProfiles,
  resolveChecklistProfileFlow,
  type AuthorizedChecklistProfile,
} from '@/lib/checklist-profile-flow'

const profiles: AuthorizedChecklistProfile[] = [
  {
    perfil_id: 'perfil-cavalo',
    perfil_codigo: 'cavalo',
    perfil_nome: 'Cavalo',
    perfil_descricao: null,
    perfil_ordem: 1,
    layout_mobile: 'cavalo',
    template_id: 'template-cavalo',
    template_codigo: 'REG.047',
    template_nome: 'Checklist Frota Padrao',
  },
  {
    perfil_id: 'perfil-p4',
    perfil_codigo: 'carreta_p4',
    perfil_nome: 'Carreta P4',
    perfil_descricao: null,
    perfil_ordem: 2,
    layout_mobile: 'carreta',
    template_id: 'template-p4',
    template_codigo: 'REG.048',
    template_nome: 'Checklist Equipamentos P4',
  },
  {
    perfil_id: 'perfil-gol',
    perfil_codigo: 'veiculo_leve_gol',
    perfil_nome: 'Gol',
    perfil_descricao: null,
    perfil_ordem: 3,
    layout_mobile: 'veiculo_leve',
    template_id: 'template-gol',
    template_codigo: 'REG.002',
    template_nome: 'Checklist Veiculo Leve Gol',
  },
  {
    perfil_id: 'perfil-fiorino',
    perfil_codigo: 'veiculo_leve_fiorino',
    perfil_nome: 'Fiorino',
    perfil_descricao: null,
    perfil_ordem: 4,
    layout_mobile: 'utilitario',
    template_id: 'template-fiorino',
    template_codigo: 'REG.003',
    template_nome: 'Checklist Veiculo Leve Fiorino',
  },
]

describe('checklist profile flow', () => {
  it('enters the only authorized profile without a selector', () => {
    expect(resolveChecklistProfileFlow([profiles[0]])).toEqual({
      kind: 'selected',
      selected: profiles[0],
    })
  })

  it('shows exactly the two authorized Gol and Fiorino profiles', () => {
    const authorized = profiles.slice(2)
    const flow = resolveChecklistProfileFlow(authorized)

    expect(flow.kind).toBe('selector')
    expect(authorized.map((profile) => profile.template_codigo)).toEqual([
      'REG.002',
      'REG.003',
    ])
  })

  it('shows the four official profiles for the homologation user', () => {
    const flow = resolveChecklistProfileFlow(profiles)

    expect(flow.kind).toBe('selector')
    expect(profiles.map((profile) => profile.perfil_codigo)).toEqual([
      'cavalo',
      'carreta_p4',
      'veiculo_leve_gol',
      'veiculo_leve_fiorino',
    ])
  })

  it('rejects a requested profile outside the authorization list', () => {
    expect(() =>
      resolveChecklistProfileFlow([profiles[0]], 'carreta_p4')
    ).toThrow('sem autorizacao')
  })

  it('filters offline and online vehicle lists by authorized profile', () => {
    const vehicles = [
      { id: 'cavalo-1', checklist_perfil_id: 'perfil-cavalo' },
      { id: 'p4-1', checklist_perfil_id: 'perfil-p4' },
      { id: 'gol-1', checklist_perfil_id: 'perfil-gol' },
      { id: 'sem-perfil', checklist_perfil_id: null },
    ]

    expect(
      filterVehiclesByAuthorizedProfiles(vehicles, ['perfil-cavalo']).map(
        (vehicle) => vehicle.id
      )
    ).toEqual(['cavalo-1'])
  })
})
