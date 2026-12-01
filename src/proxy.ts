import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { authorizedMobileModules, mobileLanding, mobileRedirect, type MobileGrant, type MobileModule } from '@/lib/mobile-access'

const PUBLIC_ROUTES = ['/login', '/offline', '/manutencao/ocorrencias']
const PWA_PUBLIC_ASSETS = [
  '/sw.js',
  '/manifest.webmanifest',
  '/icon',
  '/apple-icon',
]
const MOBILE_ONLY_PROFILES = ['motorista']
const ADMIN_ALLOWED_PROFILES = ['admin', 'frota', 'gestor', 'auditor', 'manutencao']

function isPublicRoute(pathname: string) {
  return PUBLIC_ROUTES.some((route) => pathname.startsWith(route))
}

function isMobileRoute(pathname: string) {
  return pathname.startsWith('/mobile')
}

function isAssetOrApiRoute(pathname: string) {
  return (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    PWA_PUBLIC_ASSETS.includes(pathname)
  )
}

async function getPerfilUsuario(
  supabase: ReturnType<typeof createServerClient>,
  userId: string
): Promise<{ perfil: string; somente_mobile: boolean } | null> {
  const { data } = await supabase
    .from('usuarios_perfis')
    .select('perfil, ativo, somente_mobile')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data || data.ativo === false) return null
  return typeof data.perfil === 'string' ? { perfil: data.perfil, somente_mobile: data.somente_mobile === true } : null
}

async function getMobileModules(supabase: ReturnType<typeof createServerClient>, userId: string): Promise<MobileModule[]> {
  const [modules, grants] = await Promise.all([
    supabase.from('modulos').select('id, codigo, nome, ativo, possui_mobile, rota_mobile').eq('ativo', true).eq('possui_mobile', true),
    supabase.from('usuario_modulos').select('modulo_id, ativo, pode_visualizar').eq('user_id', userId).eq('ativo', true).eq('pode_visualizar', true),
  ])
  if (modules.error || grants.error) return []
  return authorizedMobileModules((modules.data ?? []) as MobileModule[], (grants.data ?? []) as MobileGrant[])
}

export async function proxy(request: NextRequest) {
  // Assets 3D publicos usados pela tela de login.
  // Nao devem passar pela autenticacao.
  if (request.nextUrl.pathname.startsWith('/models/')) {
    return NextResponse.next()
  }

  let supabaseResponse = NextResponse.next({ request })
  let applyRefreshedCookies: (response: NextResponse) => void = () => undefined
  const redirectWithSession = (destination: string) => {
    const response = NextResponse.redirect(new URL(destination, request.url))
    applyRefreshedCookies(response)
    return response
  }
  const pathname = request.nextUrl.pathname

  if (isAssetOrApiRoute(pathname)) {
    return supabaseResponse
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          applyRefreshedCookies = (response) => {
            cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
          }
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // O Proxy precisa validar a assinatura da sessao, nao buscar novamente
  // o cadastro completo no Auth a cada navegacao. getClaims() valida o JWT
  // e usa chaves publicas em cache quando o projeto permite.
  const { data: authData, error: authError } = await supabase.auth.getClaims()
  const userId = !authError && typeof authData?.claims?.sub === 'string'
    ? authData.claims.sub
    : null

  const publicRoute = isPublicRoute(pathname)

  if (!userId && !publicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('redirectTo', pathname)
    return redirectWithSession(url.pathname + url.search)
  }

  if (!userId) {
    return supabaseResponse
  }

  const profile = await getPerfilUsuario(supabase, userId)
  const perfil = profile?.perfil ?? null
  const mobileOnly = profile?.somente_mobile === true
  const modules = mobileOnly ? await getMobileModules(supabase, userId) : []
  const landing = mobileOnly
    ? '/mobile'
    : mobileLanding(perfil, false)
  const isMobileOnly = !mobileOnly && perfil ? MOBILE_ONLY_PROFILES.includes(perfil) : false
  const isAdminAllowed = perfil ? ADMIN_ALLOWED_PROFILES.includes(perfil) : false

  // Login deve mandar cada perfil para seu ambiente correto.
  if (pathname === '/login') {
    return redirectWithSession(landing)
  }

  // Usuário de campo não deve acessar o painel administrativo.
  if (mobileOnly && pathname !== '/offline') {
    const destination = mobileRedirect(pathname, landing, modules)
    if (destination) {
      return redirectWithSession(destination)
    }
  }

  if (
    isMobileOnly &&
    !isMobileRoute(pathname) &&
    pathname !== '/configuracoes' &&
    pathname !== '/configuracoes/usuarios' &&
    !pathname.startsWith('/offline')
  ) {
    return redirectWithSession('/mobile')
  }

  // Usuário administrativo que abrir a raiz vai para o dashboard.
  if (pathname === '/' && isAdminAllowed) {
    return redirectWithSession('/dashboard')
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
