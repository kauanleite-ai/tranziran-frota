export type ChecklistReviewItem = {
  id: string
  nome: string
  documento_central?: unknown | null
  exige_foto?: boolean
  foto_politica?: {
    exige_na_natureza?: boolean
    exige_se_nao_ok?: boolean
  }
}

export type ChecklistReviewCategoryInput = {
  id: string
  nome: string
  checklist_items: ChecklistReviewItem[]
}

export type ChecklistReviewResponse = {
  resposta: 'ok' | 'nao_ok' | 'nao_aplica' | 'nao_tem' | null
  observacao: string
  fotos: unknown[]
}

export type ChecklistReviewCategory = {
  id: string
  name: string
  items: number
  ok: number
  nonConforming: number
  notApplicable: number
  automatic: number
  photos: number
}

export type ChecklistReviewNonConformity = {
  itemId: string
  categoryName: string
  itemName: string
  observation: string
  photoCount: number
  evidenceRequired: boolean
}

export type ChecklistReview = {
  totals: {
    items: number
    ok: number
    nonConforming: number
    notApplicable: number
    automatic: number
    photos: number
  }
  categories: ChecklistReviewCategory[]
  nonConformities: ChecklistReviewNonConformity[]
}

export function buildChecklistReview(
  categories: ChecklistReviewCategoryInput[],
  responses: ReadonlyMap<string, ChecklistReviewResponse>,
  additionalPhotoCount = 0,
): ChecklistReview {
  const nonConformities: ChecklistReviewNonConformity[] = []

  const reviewCategories = categories.map((category) => {
    const summary: ChecklistReviewCategory = {
      id: category.id,
      name: category.nome,
      items: category.checklist_items.length,
      ok: 0,
      nonConforming: 0,
      notApplicable: 0,
      automatic: 0,
      photos: 0,
    }

    for (const item of category.checklist_items) {
      if (item.documento_central) {
        summary.automatic += 1
        continue
      }

      const response = responses.get(item.id)
      if (!response) continue

      summary.photos += response.fotos.length

      if (response.resposta === 'ok') {
        summary.ok += 1
      }

      if (response.resposta === 'nao_ok') {
        summary.nonConforming += 1
        nonConformities.push({
          itemId: item.id,
          categoryName: category.nome,
          itemName: item.nome,
          observation: response.observacao.trim(),
          photoCount: response.fotos.length,
          evidenceRequired:
            response.resposta === 'nao_ok' ||
            item.exige_foto === true ||
            item.foto_politica?.exige_na_natureza === true ||
            item.foto_politica?.exige_se_nao_ok === true,
        })
      }

      if (
        response.resposta === 'nao_aplica' ||
        response.resposta === 'nao_tem'
      ) {
        summary.notApplicable += 1
      }
    }

    return summary
  })

  return {
    totals: reviewCategories.reduce(
      (totals, category) => ({
        items: totals.items + category.items,
        ok: totals.ok + category.ok,
        nonConforming: totals.nonConforming + category.nonConforming,
        notApplicable: totals.notApplicable + category.notApplicable,
        automatic: totals.automatic + category.automatic,
        photos: totals.photos + category.photos,
      }),
      {
        items: 0,
        ok: 0,
        nonConforming: 0,
        notApplicable: 0,
        automatic: 0,
        photos: Math.max(0, additionalPhotoCount),
      },
    ),
    categories: reviewCategories,
    nonConformities,
  }
}

export function formatChecklistOdometer(
  kilometer: number,
  origin: 'questar' | 'manual' | 'nao_aplica',
): string {
  if (origin === 'nao_aplica') return 'Não se aplica'
  return `${kilometer.toLocaleString('pt-BR')} km`
}
