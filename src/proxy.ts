import { createServerClient } from '@supabase/ssr'
import { NextResponse, userAgent, type NextRequest } from 'next/server'
import { carregarAcessoERP } from '@/lib/auth/entrada-erp'
import { destinoChecklistExclusivo, destinoEntradaERP, destinoInterno, moduloDesktop, perfilSolicitante } from '@/lib/entrada-erp'

const PUBLIC_ROUTES = ['/login', '/offline', '/manutencao/ocorrencias']
const PWA_PUBLIC_ASSETS = [
  '/sw.js',
  '/manifest.webmanifest',
  '/icon',
  '/apple-icon',
]
function isPublicRoute(pathname: string) {
  return pathname === '/primeiro-acesso' || PUBLIC_ROUTES.some((route) => pathname.startsWith(route))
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
    const url = new URL('/login', request.url)
    if (pathname !== '/') url.searchParams.set('redirectTo', pathname + request.nextUrl.search)
    return redirectWithSession(url.pathname + url.search)
  }

  if (!userId) {
    return supabaseResponse
  }

  const profile = await getPerfilUsuario(supabase, userId)
  const entrada = pathname === '/' || pathname === '/login'
  if (!profile) return entrada ? redirectWithSession('/dashboard') : supabaseResponse
  const campo = perfilSolicitante(profile.perfil) || profile.perfil === 'motorista'
  const acessoRestrito = profile.perfil !== 'admin' && (campo || profile.somente_mobile)
  if (entrada || (acessoRestrito && !publicRoute)) {
    const { codigos, filas } = await carregarAcessoERP(supabase, userId, profile.perfil)
    const checklistExclusivo = destinoChecklistExclusivo(profile, codigos, pathname, publicRoute)
    if (checklistExclusivo) return redirectWithSession(checklistExclusivo)
    if (pathname === '/login') {
      const destino = destinoInterno(request.nextUrl.searchParams.get('redirectTo'))
      if (destino) return redirectWithSession(destino)
    }
    const dispositivo = userAgent(request).device.type
    const celular = dispositivo === 'mobile' || dispositivo === 'tablet' || request.headers.get('sec-ch-ua-mobile') === '?1'
    if (entrada) return redirectWithSession(destinoEntradaERP(profile.perfil, celular, codigos, filas))

    // Contas de campo usam a interface web com os módulos já concedidos.
    const modulo = moduloDesktop(pathname)
    const os = pathname.startsWith('/os/') // A ordem individual tem RLS e validação próprias.
    const mobile = pathname === '/mobile' || pathname.startsWith('/mobile/')
    const checklistMobile = /^\/mobile\/(checklists|historico|offline|custodia)(\/|$)/.test(pathname)
    const ocorrenciasMobile = /^\/mobile\/ocorrencias(\/|$)/.test(pathname)
    if ((checklistMobile && !codigos.includes('checklist')) ||
        (ocorrenciasMobile && !codigos.includes('frota'))) {
      return new NextResponse('Módulo indisponível.', { status: 403 })
    }
    if (!mobile && !os && (!modulo || !codigos.includes(modulo)) &&
        !['/configuracoes', '/configuracoes/usuarios'].includes(pathname)) {
      return new NextResponse('Módulo indisponível.', { status: 403 })
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
