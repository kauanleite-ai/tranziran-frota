import { describe, expect, it } from 'vitest'
import { documentosCarretas, ordenarOrdensCarretas } from '@/lib/carretas-impressao'

const ordens = [
  { id: '1', numero: 1, veiculo: { placa: 'AAA1A11' }, problema: 'Assoalho', prioridade: 'media', status: 'aberta' },
  { id: '2', numero: 2, veiculo: { placa: 'AAA1A11' }, problema: 'Pneus', prioridade: 'critica', status: 'em_execucao' },
  { id: '3', numero: 3, veiculo: { placa: 'AAA1A11' }, problema: 'Mangueiras', prioridade: 'baixa', status: 'aberta' },
  { id: '4', numero: 4, veiculo: { placa: 'BBB2B22' }, problema: 'Lonas', prioridade: 'alta', status: 'aberta' },
  { id: '5', numero: 5, veiculo: { placa: 'AAA1A11' }, problema: 'Lateral', prioridade: 'alta', status: 'concluida' },
] as const

describe('encaminhamento físico de manutenção de carretas', () => {
  it('mantém a mesma ordem de prioridade na fila e na seleção de uma placa', () => {
    expect(ordenarOrdensCarretas(ordens).map(ordem => ordem.id)).toEqual(['2', '4', '5', '1', '3'])
    expect(documentosCarretas(ordens, ['1', '2']).map(doc => doc.ordens.map(ordem => ordem.id))).toEqual([['2', '1']])
    expect(documentosCarretas(ordens, ['1', '2', '3'])[0].ordens.map(ordem => ordem.id)).toEqual(['2', '1', '3'])
  })

  it('separa documentos por placa e exclui ordens encerradas', () => {
    const docs = documentosCarretas(ordens, ['1', '2', '3', '4', '5', '1'])
    expect(docs.map(doc => [doc.placa, doc.ordens.length])).toEqual([['AAA1A11', 3], ['BBB2B22', 1]])
    expect(ordens).toHaveLength(5)
  })
})
