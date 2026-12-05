import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

import { Sidebar } from '@/components/layout/Sidebar'
import { TrocarContaButton } from '@/components/auth/TrocarContaButton'

type PerfilUsuario = {
  nome: string
  perfil: string
  ativo: boolean
}

type PermissaoModulo = { modulo_id: string }
type Modulo = { id: string; codigo: string }

// Compatibilidade com os perfis legados; não concede permissões de escrita.
const FALLBACK_MODULOS: Record<string, string[]> = {
  frota: ['dashboard', 'checklist', 'frota', 'registro_vida'],
  auditor: ['checklist', 'registro_vida'],
  manutencao: ['manutencao_cavalos', 'registro_vida'],
  gestor: ['dashboard', 'checklist', 'frota', 'registro_vida'],
}

function ProjetoAtual() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  const match = url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co(?:\/|$)/i)
  return match?.[1] ?? (url.includes('localhost') || url.includes('127.0.0.1') ? 'Supabase local' : 'não identificado')
}

function AcessoIndisponivel({
  titulo,
  explicacao,
  email,
  detalhe,
}: {
  titulo: string
  explicacao: string
  email: string
  detalhe?: string
}) {
  return (
    <main className="flex min-h-screen flex-1 items-start justify-center bg-slate-100 px-4 py-16">
      <section className="w-full max-w-xl rounded-xl border border-amber-200 bg-white p-7 shadow-sm" role="alert">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-amber-700">Tranziran Frota · Acesso</p>
        <h1 className="text-xl font-bold text-slate-900">{titulo}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-700">{explicacao}</p>
        <div className="mt-5 rounded-lg bg-slate-50 p-4 text-xs leading-6 text-slate-600">
          <div><strong>Conta:</strong> {email}</div>
          <div><strong>Projeto Supabase:</strong> <code>{ProjetoAtual()}</code></div>
          {detalhe && <div><strong>Código da consulta:</strong> <code>{detalhe}</code></div>}
        </div>
        <p className="mt-4 text-sm text-slate-600">
          Nenhuma permissão foi liberada automaticamente. O administrador deve conferir o perfil,
          os módulos autorizados e se o aplicativo aponta para o banco correto.
        </p>
        <TrocarContaButton />
        <a href="/dashboard" className="mt-5 inline-flex text-sm font-semibold text-blue-700 underline">
          Tentar carregar novamente
        </a>
      </section>
    </main>
  )
}

export default async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: perfilData, error: perfilError } = await supabase
    .from('usuarios_perfis')
    .select('nome, perfil, ativo')
    .eq('user_id', user.id)
    .maybeSingle()

  const perfil = perfilData as PerfilUsuario | null

  if (perfilError) {
    console.error('[trz-frota] Falha ao obter perfil:', perfilError.code, perfilError.message)
    return <AcessoIndisponivel
      titulo="Não foi possível consultar seu perfil"
      explicacao="O login foi reconhecido, mas o banco recusou ou não concluiu a consulta de permissões. O sistema não vai simular acesso ou mostrar dados zerados."
      email={user.email ?? 'Sem e-mail'}
      detalhe={perfilError.code}
    />
  }

  if (!perfil || !perfil.ativo) {
    return <AcessoIndisponivel
      titulo={perfil ? 'Seu acesso está inativo' : 'Seu usuário não tem perfil neste banco'}
      explicacao={perfil ? 'Solicite a reativação da sua conta.' : 'A autenticação existe, mas não foi encontrado o cadastro em usuarios_perfis. Confira a conexão do ambiente antes de criar ou alterar usuários.'}
      email={user.email ?? 'Sem e-mail'}
    />
  }

  let modulosPermitidos: string[] = []
  let erroModulo: string | undefined

  if (perfil.perfil === 'admin') {
    const { data, error } = await supabase.from('modulos')
      .select('id, codigo').eq('ativo', true).order('ordem', { ascending: true })
    if (error) {
      erroModulo = error.code
      console.error('[trz-frota] Falha ao buscar módulos:', error.code, error.message)
    } else {
      modulosPermitidos = ((data ?? []) as Modulo[]).map((modulo) => modulo.codigo)
    }
  } else {
    const { data, error } = await supabase.from('usuario_modulos')
      .select('modulo_id').eq('user_id', user.id).eq('ativo', true).eq('pode_visualizar', true)
    if (error) {
      erroModulo = error.code
      console.error('[trz-frota] Falha ao buscar permissões:', error.code, error.message)
    } else {
      const ids = [...new Set(((data ?? []) as PermissaoModulo[]).map((permissao) => permissao.modulo_id))]
      if (ids.length > 0) {
        const { data: modulosData, error: modulosError } = await supabase.from('modulos')
          .select('id, codigo').in('id', ids).eq('ativo', true).order('ordem', { ascending: true })
        if (modulosError) {
          erroModulo = modulosError.code
          console.error('[trz-frota] Falha ao buscar módulos permitidos:', modulosError.code, modulosError.message)
        } else {
          modulosPermitidos = ((modulosData ?? []) as Modulo[]).map((modulo) => modulo.codigo)
        }
      }
    }
    if (!erroModulo && modulosPermitidos.length === 0 && FALLBACK_MODULOS[perfil.perfil]) {
      modulosPermitidos = FALLBACK_MODULOS[perfil.perfil]
    }
  }

  if (erroModulo || modulosPermitidos.length === 0) {
    return <AcessoIndisponivel
      titulo={erroModulo ? 'Não foi possível carregar os módulos' : 'Nenhum módulo operacional disponível'}
      explicacao={erroModulo ? 'A consulta de permissões falhou. Verifique a conexão e as regras de acesso.' : 'Sua conta está ativa, mas não há módulos autorizados disponíveis neste ambiente.'}
      email={user.email ?? 'Sem e-mail'}
      detalhe={erroModulo}
    />
  }

  return (
    <div className="trz-erp-shell trz-r3-shell flex min-h-screen bg-surface-muted">
      <a className="trz-skip-link" href="#conteudo-principal">Pular para o conteúdo</a>
      <Sidebar userName={perfil.nome || user.email} userPerfil={perfil.perfil} allowedModules={modulosPermitidos} />
      <main id="conteudo-principal" tabIndex={-1} className="trz-erp-main flex min-h-screen min-w-0 flex-1 flex-col bg-surface-muted">
        {children}
      </main>
    </div>
  )
}
