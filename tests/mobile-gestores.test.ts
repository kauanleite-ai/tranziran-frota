import { describe, expect, it } from 'vitest'
import {
  destinoEntradaERP, destinoInterno, moduloDesktop, setoresOperacionaisAutorizados,
} from '../src/lib/entrada-erp'
import { filtrarFilaOS, etapaOS } from '../src/lib/fila-os'

const setores = ['carretas', 'borracharia'].map((slug, index) => ({
  id: slug, codigo: index ? slug : 'manutencao_carretas', setor_id: slug,
  nome: slug, ativo: true,
}))
const grant = (modulo_id: string, editar: boolean, aprovar = false) => ({
  modulo_id, ativo: true, pode_visualizar: true, pode_editar: editar, pode_aprovar: aprovar,
})

describe('entrada por dispositivo e escopo', () => {
  it('abre a fila do gestor com um setor e o seletor com vários', () => {
    const filas = setoresOperacionaisAutorizados('gestor', setores, [grant('carretas', true), grant('borracharia', false, true)], ['carretas', 'borracharia'])
    expect(destinoEntradaERP('gestor', true, ['manutencao_carretas'], filas.slice(0, 1))).toBe('/mobile/carretas')
    expect(destinoEntradaERP('gestor', true, [], filas)).toBe('/mobile/setores')
    expect(destinoEntradaERP('gestor', false, ['manutencao_carretas'], filas)).toBe('/manutencao-carretas/os')
  })

  it('distingue leitura de responsabilidade pela OS no perfil de Frota', () => {
    const consultar = setoresOperacionaisAutorizados('frota', setores, [grant('carretas', false)], ['carretas'])
    expect(destinoEntradaERP('frota', true, ['checklist'], consultar)).toBe('/mobile/checklists/novo')

    const tratar = setoresOperacionaisAutorizados('frota', setores, [grant('carretas', true)], ['carretas'])
    expect(destinoEntradaERP('frota', true, ['checklist'], tratar)).toBe('/mobile/carretas')

    const priorizar = setoresOperacionaisAutorizados('frota', setores, [grant('carretas', false, true)], ['carretas'])
    expect(destinoEntradaERP('frota', true, ['checklist'], priorizar)).toBe('/mobile/carretas')
  })

  it('exige o setor e o grant de leitura mesmo com edição concedida', () => {
    expect(setoresOperacionaisAutorizados('gestor', setores, [grant('borracharia', true)], ['carretas'])).toEqual([])
    expect(setoresOperacionaisAutorizados('gestor', setores, [{ ...grant('carretas', true), pode_visualizar: false }], ['carretas'])).toEqual([])
  })

  it.each(['coordenador', 'supervisor'])('abre os checklists de %s sem conceder fila de gestão', perfil => {
    expect(destinoEntradaERP(perfil, true, ['checklist'], [])).toBe('/mobile/checklists/novo')
    expect(destinoEntradaERP(perfil, false, ['checklist'], [])).toBe('/checklists')
    expect(setoresOperacionaisAutorizados(perfil, setores, [grant('carretas', true, true)], ['carretas'])).toEqual([])
  })

  it('escolhe a interface do dispositivo e preserva links da mesma interface', () => {
    const filas = [{ href: '/mobile/carretas', web: '/manutencao-carretas/os' }]
    expect(destinoEntradaERP('coordenador', true, ['checklist', 'dashboard'], [], '/dashboard')).toBe('/mobile/checklists/novo')
    expect(destinoEntradaERP('coordenador', false, ['checklist', 'dashboard'], [], '/mobile/checklists/novo')).toBe('/dashboard')
    expect(destinoEntradaERP('gestor', true, ['manutencao_carretas'], filas, '/manutencao-carretas/os')).toBe('/mobile/carretas')
    expect(destinoEntradaERP('gestor', true, ['manutencao_carretas'], filas, '/mobile/carretas/os/123')).toBe('/mobile/carretas/os/123')
    expect(destinoEntradaERP('gestor', false, ['manutencao_carretas'], filas, '/mobile/carretas')).toBe('/manutencao-carretas/os')
    expect(destinoEntradaERP('gestor', true, [], [])).toBe('/dashboard')
  })

  it('preserva link interno com filtros e rejeita destinos externos', () => {
    expect(destinoInterno('/mobile/carretas/os/123?status=aberta')).toBe('/mobile/carretas/os/123?status=aberta')
    for (const target of ['//example.com', '/\\example.com', '/%2fexample.com', '/login?next=/dashboard']) {
      expect(destinoInterno(target)).toBeNull()
    }
    expect(moduloDesktop('/configuracoes/telemetria')).toBe('administracao')
    expect(moduloDesktop('/checklists/novo')).toBe('checklist')
    expect(moduloDesktop('/manutencao-leves/os')).toBe('manutencao_leves')
  })
})

describe('fila mobile', () => {
  const ordem = (numero: number, placa: string, prioridade: 'baixa' | 'critica', status: string, resolvida_em: string | null = null) => ({
    id: String(numero), numero, veiculo: { placa }, problema: 'Defeito', prioridade, status, resolvida_em,
  })
  const ordens = [
    ordem(1, 'ABC-1D23', 'baixa', 'aberta'),
    ordem(2, 'XYZ-9E87', 'critica', 'aberta'),
    ordem(3, 'ABC-1D23', 'critica', 'aguardando_validacao', '2026-12-02'),
    ordem(4, 'ABC-1D23', 'critica', 'concluida'),
  ]
  it('ordena as OS da placa pela mesma prioridade do web e filtra encerradas', () => {
    expect(filtrarFilaOS(ordens, 'abc1d23', 'ativas').map(o => o.numero)).toEqual([3, 1])
    expect(filtrarFilaOS(ordens, 'ABC', 'concluida').map(o => o.numero)).toEqual([4])
  })
  it('distingue Resolvida de Aguardando validação sem mudar o estado do banco', () => {
    expect(etapaOS(ordens[2])).toBe('resolvida')
    expect(etapaOS({ status: 'aguardando_validacao', resolvida_em: null })).toBe('aguardando_validacao')
  })
})
