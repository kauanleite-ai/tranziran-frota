export type EventoVidaNormalizavel = {
  id: string
  tipo_evento: string
  titulo: string
  origem_tipo: string | null
  origem_id: string | null
  data_evento: string
}


export function normalizarOrigemVida(
  origemTipo: string | null
) {

  if (!origemTipo) {
    return null
  }


  const origem =
    origemTipo
      .trim()
      .toLowerCase()


  if (
    origem === 'ordem_trabalho' ||
    origem === 'ordem_servico' ||
    origem === 'os'
  ) {

    return 'ordem_servico'
  }


  if (
    origem === 'checklist' ||
    origem === 'checklist_base' ||
    origem.startsWith('checklist_')
  ) {

    return 'checklist'
  }


  if (
    origem === 'auditoria' ||
    origem.startsWith('auditoria_')
  ) {

    return 'auditoria'
  }


  if (
    origem === 'ocorrencia' ||
    origem.startsWith('ocorrencia_')
  ) {

    return 'ocorrencia'
  }


  if (
    origem === 'motorista' ||
    origem.includes('motorista')
  ) {

    return 'motorista'
  }


  return origem
}


export function chaveOrigemVida(
  origemTipo: string | null,
  origemId: string | null
) {

  const origem =
    normalizarOrigemVida(
      origemTipo
    )


  if (
    !origem ||
    !origemId
  ) {

    return null
  }


  return `${origem}:${origemId}`
}


function geracaoOrdem(
  evento: EventoVidaNormalizavel
):
  | 'legado'
  | 'moderno'
  | null {

  const tipo =
    evento.tipo_evento.toLowerCase()

  const origem =
    evento.origem_tipo
      ?.toLowerCase() ??
    ''

  const titulo =
    evento.titulo
      .trim()
      .toUpperCase()


  if (
    tipo.startsWith(
      'ordem_trabalho'
    ) ||
    origem ===
      'ordem_trabalho' ||
    titulo.startsWith(
      'OT #'
    )
  ) {

    return 'legado'
  }


  if (
    tipo.startsWith(
      'ordem_servico'
    ) ||
    origem ===
      'ordem_servico' ||
    titulo.startsWith(
      'OS #'
    )
  ) {

    return 'moderno'
  }


  return null
}


function etapaOrdem(
  evento: EventoVidaNormalizavel
) {

  const texto =
    (
      evento.tipo_evento +
      ' ' +
      evento.titulo
    ).toLowerCase()


  if (
    texto.includes('aberta') ||
    texto.includes('abertura')
  ) {

    return 'abertura'
  }


  if (
    texto.includes('concl')
  ) {

    return 'conclusao'
  }


  if (
    texto.includes('status')
  ) {

    return 'status'
  }


  return evento.tipo_evento
    .toLowerCase()
    .replace(
      'ordem_trabalho',
      'ordem_servico'
    )
}


/**
 * Consolida somente duplicidades tecnicas conhecidas.
 *
 * Nao remove fatos operacionais diferentes.
 *
 * Regra principal:
 * um evento legado OT e um evento moderno OS referentes
 * a mesma ordem, mesma etapa e praticamente no mesmo
 * instante representam o mesmo fato.
 */
export function consolidarEventosVida<
  T extends EventoVidaNormalizavel
>(
  entrada: T[]
):
T[] {

  const eventos =
    [...entrada].sort(
      (a, b) =>
        new Date(
          b.data_evento
        ).getTime() -
        new Date(
          a.data_evento
        ).getTime()
    )


  const resultado: T[] = []


  for (const evento of eventos) {

    const origem =
      normalizarOrigemVida(
        evento.origem_tipo
      )

    const geracao =
      geracaoOrdem(
        evento
      )


    if (
      origem ===
        'ordem_servico' &&
      evento.origem_id &&
      geracao
    ) {

      const etapa =
        etapaOrdem(
          evento
        )


      const indiceDuplicado =
        resultado.findIndex(
          (existente) => {

            if (
              normalizarOrigemVida(
                existente.origem_tipo
              ) !==
                'ordem_servico' ||
              existente.origem_id !==
                evento.origem_id
            ) {

              return false
            }


            const geracaoExistente =
              geracaoOrdem(
                existente
              )


            if (
              !geracaoExistente ||
              geracaoExistente ===
                geracao
            ) {

              return false
            }


            if (
              etapaOrdem(
                existente
              ) !==
                etapa
            ) {

              return false
            }


            const diferenca =
              Math.abs(
                new Date(
                  existente.data_evento
                ).getTime() -
                new Date(
                  evento.data_evento
                ).getTime()
              )


            return diferenca <= 10000
          }
        )


      if (
        indiceDuplicado >= 0
      ) {

        if (
          geracao ===
          'moderno'
        ) {

          resultado[
            indiceDuplicado
          ] =
            evento
        }


        continue
      }
    }


    resultado.push(
      evento
    )
  }


  return resultado
}