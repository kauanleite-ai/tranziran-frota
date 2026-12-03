import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { proxy } from '../src/proxy'

const { contexto } = vi.hoisted(() => ({ contexto: { perfil: 'coordenador', codigos: ['checklist', 'dashboard'], filas: [] as { href: string; web: string; podeTratar?: boolean }[] } }))

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: 'test-user' } }, error: null }) },
    from: () => ({
      select: () => ({ eq: () => ({
        maybeSingle: async () => ({ data: { perfil: contexto.perfil, somente_mobile: true, ativo: true } }),
      }) }),
    }),
  }),
}))
vi.mock('@/lib/auth/entrada-erp', () => ({ carregarAcessoERP: async () => contexto }))

const navegadores = {
  iOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  Android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
}

async function entrar(navegador: keyof typeof navegadores, retorno: string) {
  const url = new URL('https://erp.example/')
  url.searchParams.set('redirectTo', retorno)
  const resposta = await proxy(new NextRequest(url, { headers: { 'user-agent': navegadores[navegador] } }))
  return resposta.headers.get('location')
}

describe('entrada autenticada por dispositivo', () => {
  it.each(['iOS', 'Android', 'desktop'] as const)('abre o checklist no ambiente correto em %s', async navegador => {
    contexto.perfil = 'coordenador'
    contexto.codigos = ['checklist', 'dashboard']
    contexto.filas = []
    expect(await entrar(navegador, '/dashboard')).toBe(navegador === 'desktop'
      ? 'https://erp.example/dashboard' : 'https://erp.example/mobile/checklists/novo')
  })

  it.each(['iOS', 'Android'] as const)('abre novo checklist de Frota com fila de consulta em %s', async navegador => {
    contexto.perfil = 'frota'
    contexto.codigos = ['checklist', 'frota']
    contexto.filas = [{ href: '/mobile/frota', web: '/frota/os', podeTratar: false }]
    expect(await entrar(navegador, '/mobile/frota')).toBe('https://erp.example/mobile/checklists/novo')
    expect(await entrar(navegador, '/mobile/checklists/novo?grupo=2')).toBe('https://erp.example/mobile/checklists/novo?grupo=2')
  })

  it('mantém a fila para o responsável pela tratativa do setor com acesso ao checklist', async () => {
    contexto.perfil = 'manutencao'
    contexto.codigos = ['checklist', 'manutencao_carretas']
    contexto.filas = [{ href: '/mobile/carretas', web: '/manutencao-carretas/os', podeTratar: true }]
    expect(await entrar('iOS', '/')).toBe('https://erp.example/mobile/carretas')
  })

  it('mantém o destino autorizado quando o usuário não tem acesso ao checklist', async () => {
    contexto.perfil = 'auditor'
    contexto.codigos = ['registro_vida']
    contexto.filas = []
    expect(await entrar('Android', '/')).toBe('https://erp.example/registro-vida')
  })

  it.each(['iOS', 'Android', 'desktop'] as const)('abre a fila autorizada de Carretas em %s', async navegador => {
    contexto.perfil = 'gestor'
    contexto.codigos = ['manutencao_carretas']
    contexto.filas = [{ href: '/mobile/carretas', web: '/manutencao-carretas/os' }]
    expect(await entrar(navegador, '/manutencao-carretas/os')).toBe(navegador === 'desktop'
      ? 'https://erp.example/manutencao-carretas/os' : 'https://erp.example/mobile/carretas')
  })
})
