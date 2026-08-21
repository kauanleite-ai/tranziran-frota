export interface DefeitoChecklistPossivel {
  id: string
  nome: string

  grupo_id: string
  grupo_nome: string

  impeditivo: boolean

  padrao: boolean
  ordem: number
}


export type LadoPneuEdicao =
  | ''
  | 'E'
  | 'D'
  | 'estepe'


export type EixoPneuEdicao =
  | ''
  | '1'
  | '2'


export type PosicaoPneuEdicao =
  | ''
  | 'interno'
  | 'externo'
  | 'estepe'


export interface PneuProblemaEdicao {
  localId: string

  lado:
    LadoPneuEdicao

  eixo:
    EixoPneuEdicao

  posicao:
    PosicaoPneuEdicao

  defeito_ids:
    string[]
}


export function novoPneuProblema():
PneuProblemaEdicao {
  return {
    localId:
      crypto.randomUUID(),

    lado:
      '',

    eixo:
      '',

    posicao:
      '',

    defeito_ids:
      [],
  }
}


export function pneuProblemaCompleto(
  pneu:
    PneuProblemaEdicao
) {
  if (
    pneu.lado ===
    'estepe'
  ) {
    return (
      pneu.posicao ===
        'estepe' &&
      pneu.defeito_ids.length >
        0
    )
  }

  return (
    (
      pneu.lado === 'E' ||
      pneu.lado === 'D'
    ) &&
    (
      pneu.eixo === '1' ||
      pneu.eixo === '2'
    ) &&
    (
      pneu.posicao ===
        'interno' ||
      pneu.posicao ===
        'externo'
    ) &&
    pneu.defeito_ids.length >
      0
  )
}