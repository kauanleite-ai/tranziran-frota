export const SETORES_OPERACIONAIS = {
  carretas: { codigo: 'manutencao_carretas', web: '/manutencao-carretas/os' },
  manutencao: { codigo: 'manutencao_cavalos', web: '/manutencao/os' },
  leves: { codigo: 'manutencao_leves', web: '/manutencao-leves/os' },
  borracharia: { codigo: 'borracharia', web: '/borracharia/os' },
  frota: { codigo: 'frota', web: '/frota/os' },
  lavagem: { codigo: 'lavagem', web: '/lavagem/os' },
  rastreamento: { codigo: 'rastreamento', web: '/rastreamento/os' },
  abastecimento: { codigo: 'abastecimento', web: '/abastecimento/os' },
} as const

export type ModuloERP = {
  id: string
  codigo: string
  setor_id: string | null
  nome: string
  ativo: boolean
}
export type PermissaoERP = {
  modulo_id: string
  ativo: boolean
  pode_visualizar: boolean
  pode_editar: boolean
  pode_aprovar: boolean
}

export function perfilSolicitante(perfil: string | null) {
  return perfil === 'coordenador' || perfil === 'supervisor'
}

export function setoresOperacionaisAutorizados(
  perfil: string | null, modulos: ModuloERP[], grants: PermissaoERP[], setores: string[],
) {
  if (!perfil || perfilSolicitante(perfil) || perfil === 'motorista') return []
  const visiveis = new Map(grants.filter(grant => grant.ativo && grant.pode_visualizar).map(grant => [grant.modulo_id, grant]))
  return Object.entries(SETORES_OPERACIONAIS).flatMap(([slug, rotas]) => {
    const modulo = modulos.find(item => item.codigo === rotas.codigo && item.ativo)
    if (!modulo) return []
    const grant = visiveis.get(modulo.id)
    const admin = perfil === 'admin'
    if (!admin && (!modulo.setor_id || !setores.includes(modulo.setor_id) || !grant)) return []
    return [{
      ...rotas, slug, modulo, href: `/mobile/${slug}`,
      podeAprovar: admin || grant?.pode_aprovar === true,
    }]
  })
}

export function destinoChecklistExclusivo(
  conta: { perfil: string; somente_mobile: boolean },
  codigos: string[],
  pathname: string,
  rotaPublica: boolean,
) {
  if (!conta.somente_mobile || !codigos.includes('checklist')) return null
  if (!perfilSolicitante(conta.perfil) && conta.perfil !== 'motorista') return null
  if (pathname === '/login' || (!rotaPublica && !/^\/mobile(?:\/|$)/.test(pathname))) {
    return '/mobile/checklists/novo'
  }
  return null
}

export function destinoEntradaERP(
  perfil: string | null, celular: boolean, codigos: string[],
  filas: { href: string; web: string }[],
) {
  if (celular && perfilSolicitante(perfil) && codigos.includes('checklist')) return '/mobile/checklists'
  if (celular && perfil === 'motorista' && codigos.includes('checklist')) return '/mobile'
  if (celular && perfil !== 'admin' && filas.length) return filas.length === 1 ? filas[0].href : '/mobile/setores'
  if (perfil === 'admin' || codigos.includes('dashboard')) return '/dashboard'
  if (codigos.includes('checklist')) return '/checklists'
  if (filas.length) return filas[0].web
  if (codigos.includes('registro_vida')) return '/registro-vida'
  return '/dashboard'
}

const MODULOS_WEB: Record<string, string> = {
  dashboard: 'dashboard', checklists: 'checklist', documentos: 'frota', ocorrencias: 'frota',
  veiculos: 'frota', motoristas: 'frota', configuracoes: 'administracao',
  'registro-vida': 'registro_vida',
}

export function moduloDesktop(pathname: string) {
  const raiz = pathname.split('/')[1]
  const setor = Object.values(SETORES_OPERACIONAIS).find(item => item.web.split('/')[1] === raiz)
  return setor?.codigo ?? MODULOS_WEB[raiz] ?? null
}

export function destinoInterno(entrada: string | null) {
  if (!entrada?.startsWith('/') || /^\/(?:\/|\\|%2f|%5c)/i.test(entrada) || /[\\\u0000-\u001f]/.test(entrada)) return null
  const origem = 'https://erp.invalid'
  const url = new URL(entrada, origem)
  if (url.origin !== origem || url.pathname === '/login' || url.pathname.startsWith('/api/')) return null
  return url.pathname + url.search + url.hash
}
