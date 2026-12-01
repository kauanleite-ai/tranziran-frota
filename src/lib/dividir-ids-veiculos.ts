/**
 * PostgREST codifica filtros .in() na URL. Listas grandes de UUIDs
 * podem ultrapassar o limite de requisicao de proxies e gateways.
 * Mantem o escopo autorizado e distribui a consulta em URLs curtas.
 */
export function dividirIdsVeiculos(ids: readonly string[], tamanho = 75): string[][] {
  if (!Number.isInteger(tamanho) || tamanho < 1) {
    throw new Error('Tamanho do lote de veiculos invalido.')
  }

  const unicos = [...new Set(ids.filter(Boolean))]
  const lotes: string[][] = []
  for (let inicio = 0; inicio < unicos.length; inicio += tamanho) {
    lotes.push(unicos.slice(inicio, inicio + tamanho))
  }
  return lotes
}
