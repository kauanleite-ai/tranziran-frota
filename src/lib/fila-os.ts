import { ordenarOrdensCarretas, ordemCarretasAberta } from './carretas-impressao'
import type { StatusOSDetalhe } from '@/types/os-operacional'

export const ETAPAS_OS: Record<StatusOSDetalhe, string> = {
  aberta: 'Aberta',
  triagem: 'Em análise',
  em_execucao: 'Em tratamento',
  aguardando_peca: 'Aguardando peça',
  aguardando_terceiro: 'Aguardando terceiro',
  aguardando_validacao: 'Aguardando validação',
  resolvida: 'Resolvida',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
}

export function etapaOS(ordem: {status: string; resolvida_em?: string | null}) {
  return ordem.status === 'aguardando_validacao' && ordem.resolvida_em ? 'resolvida' : ordem.status
}

type OrdemFiltro = Parameters<typeof ordenarOrdensCarretas>[0][number] & { resolvida_em?: string | null }

export function filtrarFilaOS<T extends OrdemFiltro>(ordens: readonly T[], placa: string, status: string) {
  const normalizar = (valor: string) => valor.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const busca = normalizar(placa)
  return ordenarOrdensCarretas(ordens.filter(ordem =>
    (!busca || normalizar(ordem.veiculo?.placa ?? '').includes(busca)) &&
    (status === 'todas' || (status === 'ativas' ? ordemCarretasAberta(ordem) : etapaOS(ordem) === status))
  ))
}
