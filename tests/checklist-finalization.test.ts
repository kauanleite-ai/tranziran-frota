import { describe, expect, it, vi } from 'vitest'

import {
  synchronizeVehicleDriverLink,
  type VehicleDriverLinkGateway,
} from '@/lib/checklist-driver-link'
import { publicChecklistFinalizationError } from '@/lib/checklist-finalization-result'

function gateway(
  active: { id: string; motoristaId: string } | null
): VehicleDriverLinkGateway {
  return {
    findActive: vi.fn().mockResolvedValue(active),
    closeActive: vi.fn().mockResolvedValue(undefined),
    createActive: vi.fn().mockResolvedValue(undefined),
  }
}

describe('finalizacao de checklist por motorista', () => {
  it('sincroniza o motorista selecionado pela fronteira server-side', async () => {
    const repository = gateway(null)

    await expect(
      synchronizeVehicleDriverLink(repository, {
        vehicleId: 'veiculo-1',
        driverId: 'motorista-1',
        date: '2026-09-16',
      })
    ).resolves.toBe('updated')

    expect(repository.closeActive).toHaveBeenCalledWith(
      'veiculo-1',
      '2026-09-16'
    )
    expect(repository.createActive).toHaveBeenCalledWith({
      vehicleId: 'veiculo-1',
      driverId: 'motorista-1',
      startDate: '2026-09-16',
    })
  })

  it('nao regrava um vinculo que ja corresponde ao motorista selecionado', async () => {
    const repository = gateway({ id: 'vinculo-1', motoristaId: 'motorista-1' })

    await expect(
      synchronizeVehicleDriverLink(repository, {
        vehicleId: 'veiculo-1',
        driverId: 'motorista-1',
        date: '2026-09-16',
      })
    ).resolves.toBe('unchanged')

    expect(repository.closeActive).not.toHaveBeenCalled()
    expect(repository.createActive).not.toHaveBeenCalled()
  })

  it('nao envia detalhes internos inesperados ao navegador', () => {
    expect(
      publicChecklistFinalizationError(
        new Error('new row violates row-level security policy for table x')
      )
    ).toBe(
      'Não foi possível finalizar o checklist. Nenhum novo envio deve ser feito até verificar o status.'
    )
  })
})
