import { describe, expect, it } from 'vitest'

import {
  buildChecklistReview,
  formatChecklistOdometer,
} from '../src/lib/checklist-review'

const categorias = [
  {
    id: 'categoria-seguranca',
    nome: 'Segurança',
    checklist_items: [
      { id: 'item-luzes', nome: 'Luzes' },
      { id: 'item-pneu', nome: 'Pneu dianteiro' },
      { id: 'item-documento', nome: 'Licenciamento', documento_central: { id: 'doc-ficticio' } },
    ],
  },
]

describe('revisão do checklist antes do envio', () => {
  it('resume respostas, documentos automáticos, fotos e não conformidades', () => {
    const respostas = new Map([
      ['item-luzes', { resposta: 'ok' as const, observacao: '', fotos: [] }],
      ['item-pneu', {
        resposta: 'nao_ok' as const,
        observacao: 'Desgaste acima do esperado',
        fotos: [{ storage_path: 'isolado/foto-1.jpg' }, { storage_path: 'isolado/foto-2.jpg' }],
      }],
    ])

    const review = buildChecklistReview(categorias, respostas)

    expect(review.totals).toEqual({
      items: 3,
      ok: 1,
      nonConforming: 1,
      notApplicable: 0,
      automatic: 1,
      photos: 2,
    })
    expect(review.categories[0]).toMatchObject({
      id: 'categoria-seguranca',
      name: 'Segurança',
      ok: 1,
      nonConforming: 1,
      notApplicable: 0,
      automatic: 1,
    })
    expect(review.nonConformities).toEqual([
      {
        itemId: 'item-pneu',
        categoryName: 'Segurança',
        itemName: 'Pneu dianteiro',
        observation: 'Desgaste acima do esperado',
        photoCount: 2,
        evidenceRequired: true,
      },
    ])
  })

  it('mantém a ausência de hodômetro da carreta P4 explícita', () => {
    expect(formatChecklistOdometer(0, 'nao_aplica')).toBe('Não se aplica')
    expect(formatChecklistOdometer(123456, 'manual')).toBe('123.456 km')
  })

  it('inclui fotos-base e de avarias no total de evidências', () => {
    const respostas = new Map([
      ['item-luzes', { resposta: 'ok' as const, observacao: '', fotos: [] }],
    ])

    expect(buildChecklistReview(categorias, respostas, 11).totals.photos).toBe(11)
  })
})
