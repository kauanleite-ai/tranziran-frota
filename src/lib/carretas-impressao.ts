export const PRIORIDADES_CARRETAS = {
  critica: 'Crítica',
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
} as const

type Prioridade = keyof typeof PRIORIDADES_CARRETAS
type Ordem = {
  id: string
  numero: number
  veiculo: { placa: string } | null
  problema: string
  prioridade: Prioridade
  status: string
}

const ordemPrioridades = Object.keys(PRIORIDADES_CARRETAS)

export function ordenarOrdensCarretas<T extends Ordem>(ordens: readonly T[]) {
  return [...ordens].sort((a, b) =>
    ordemPrioridades.indexOf(a.prioridade) - ordemPrioridades.indexOf(b.prioridade) ||
    a.numero - b.numero
  )
}

export function ordemCarretasAberta(ordem: Ordem) {
  return ordem.status !== 'concluida' && ordem.status !== 'cancelada'
}

export function documentosCarretas<T extends Ordem>(ordens: readonly T[], ids: Iterable<string>) {
  const selecionadas = new Set(ids)
  const placas = new Map<string, T[]>()
  for (const ordem of ordenarOrdensCarretas(ordens)) {
    const placa = ordem.veiculo?.placa
    if (!placa || !selecionadas.has(ordem.id) || !ordemCarretasAberta(ordem)) continue
    const grupo = placas.get(placa) ?? []
    grupo.push(ordem)
    placas.set(placa, grupo)
  }
  return [...placas].map(([placa, ordens]) => ({ placa, ordens }))
}

export function abrirImpressaoCarretas({ placa, ordens }: { placa: string; ordens: Ordem[] }) {
  const janela = window.open('', '_blank')
  if (!janela) return false
  janela.opener = null
  const doc = janela.document
  doc.documentElement.lang = 'pt-BR'
  doc.title = `OS Carretas - ${placa}`
  const estilo = doc.createElement('style')
  estilo.textContent = `
    @page { size: A4; margin: 15mm; }
    body { font: 11pt/1.4 Arial, sans-serif; color: #111; }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td { padding: 7pt; text-align: left; border-bottom: 1px solid #bbb; }
    th:first-child, td:first-child, th:last-child, td:last-child { width: 16%; }
    td { overflow-wrap: anywhere; }
    thead tr:first-child th { font-size: 15pt; }
  `
  doc.head.append(estilo)
  const tabela = doc.createElement('table')
  const cabecalho = tabela.createTHead()
  const identificacao = doc.createElement('th')
  identificacao.colSpan = 3
  identificacao.textContent = `Manutenção de Carretas · Placa ${placa}`
  cabecalho.insertRow().append(identificacao)
  const colunas = cabecalho.insertRow()
  for (const label of ['Número da OS', 'Problema', 'Prioridade']) {
    const coluna = doc.createElement('th')
    coluna.scope = 'col'
    coluna.textContent = label
    colunas.append(coluna)
  }
  const corpo = tabela.createTBody()
  for (const ordem of ordens) {
    const linha = corpo.insertRow()
    linha.insertCell().textContent = `#${ordem.numero}`
    linha.insertCell().textContent = ordem.problema
    linha.insertCell().textContent = PRIORIDADES_CARRETAS[ordem.prioridade]
  }
  doc.body.append(tabela)
  janela.focus()
  janela.print()
  return true
}
