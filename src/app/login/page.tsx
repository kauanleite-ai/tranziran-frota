'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import {
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react'

const LoginScene3D = dynamic(
  () =>
    import('@/components/login/LoginScene3D').then(
      (module) => module.LoginScene3D
    ),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 bg-gradient-to-br from-[#103d83] via-[#0d2d64] to-[#07182e]" />
    ),
  }
)

export default function LoginPage() {
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    setErro(null)
    setCarregando(true)

    const supabase = createClient()

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: senha,
    })

    if (error) {
      setErro('E-mail ou senha inválidos.')
      setCarregando(false)
      return
    }

    const userId = data.user?.id

    if (userId) {
      const { data: perfil } = await supabase
        .from('usuarios_perfis')
        .select('perfil')
        .eq('user_id', userId)
        .maybeSingle()

      if (
        perfil?.perfil === 'motorista' ||
        perfil?.perfil === 'conferente'
      ) {
        router.push('/mobile')
        router.refresh()
        return
      }
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#edf3fb]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 login-grid-bg opacity-40" />
        <div className="absolute -left-28 top-12 h-72 w-72 rounded-full bg-[#11408f]/10 blur-3xl" />
        <div className="absolute right-0 top-0 h-[420px] w-[420px] rounded-full bg-[#ff335f]/5 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-60 w-60 rounded-full bg-[#123f8d]/8 blur-3xl" />
      </div>

      <div className="relative flex min-h-screen flex-col lg:flex-row">
        <section className="relative hidden min-h-screen overflow-hidden border-r border-white/10 bg-[#0b2d63] text-white lg:flex lg:w-[56%] lg:flex-col">
          <LoginScene3D />

          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#071d43]/30 via-transparent to-[#06152e]/18" />

          <div className="relative z-20 flex items-center justify-between px-10 pt-9">
            <div className="rounded-[22px] bg-white px-4 py-3 shadow-[0_18px_45px_rgba(0,0,0,0.20)]">
              <Image
                src="/branding/logo-tranziran.png"
                alt="Tranziran"
                width={205}
                height={50}
                priority
                className="h-9 w-auto object-contain"
              />
            </div>

            <div className="rounded-full border border-white/15 bg-[#061a3b]/52 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-white/80 backdrop-blur-md">
              Registro de Vida da Frota
            </div>
          </div>

          <div className="pointer-events-none relative z-20 px-10 pt-12 xl:px-14 xl:pt-14">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#061a3b]/48 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-blue-100 backdrop-blur-md">
              Tranziran Frota
              <span className="h-1 w-1 rounded-full bg-[#ff335f]" />
              Operação integrada
            </div>

            <h1 className="mt-5 max-w-[650px] text-[42px] font-bold leading-[1.06] tracking-[-0.035em] text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.26)] xl:text-[52px]">
              Controle da frota
              <span className="block text-blue-100/95">
                do campo ao histórico.
              </span>
            </h1>

            <div className="mt-5 flex items-center gap-3 text-sm font-medium text-blue-100/80 drop-shadow">
              <span>Checklist</span>
              <span className="h-1 w-1 rounded-full bg-white/40" />
              <span>Documentos</span>
              <span className="h-1 w-1 rounded-full bg-white/40" />
              <span>Histórico</span>
            </div>
          </div>

          <div className="pointer-events-none relative z-20 mt-auto px-10 pb-7">
            <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-[#06162f]/62 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-100/75 backdrop-blur-md">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-30" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              Operação em movimento
            </div>
          </div>
        </section>

        <section className="flex flex-1 items-center justify-center p-6 sm:p-8 lg:p-10">
          <div className="w-full max-w-md">
            <div className="mb-6 rounded-[26px] border border-white/70 bg-white/85 p-4 shadow-[0_15px_45px_rgba(12,45,107,0.10)] backdrop-blur lg:hidden">
              <div className="inline-flex rounded-2xl bg-white px-3 py-2 shadow-sm">
                <Image
                  src="/branding/logo-tranziran.png"
                  alt="Tranziran"
                  width={185}
                  height={44}
                  priority
                  className="h-8 w-auto object-contain"
                />
              </div>

              <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">
                Frota Operacional
              </p>
            </div>

            <div className="rounded-[34px] border border-white/80 bg-white/92 p-8 shadow-[0_24px_70px_rgba(12,45,107,0.12)] backdrop-blur">
              <div className="mb-8">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-[#123f8d]">
                  Acesso seguro
                </div>

                <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
                  Entrar na operação
                </h2>

                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Acesse sua área de trabalho no Tranziran Frota.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    E-mail
                  </label>

                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu.email@tranziran.com"
                    required
                    autoComplete="email"
                    className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-[#123f8d] focus:bg-white focus:ring-4 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Senha
                  </label>

                  <div className="relative">
                    <input
                      type={mostrarSenha ? 'text' : 'password'}
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      placeholder="Digite sua senha"
                      required
                      autoComplete="current-password"
                      className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 pr-12 text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-[#123f8d] focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />

                    <button
                      type="button"
                      onClick={() => setMostrarSenha(!mostrarSenha)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 transition-colors hover:text-[#123f8d]"
                      aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {mostrarSenha ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>

                {erro && (
                  <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {erro}
                  </div>
                )}

                <Button
                  type="submit"
                  loading={carregando}
                  size="lg"
                  className="h-12 w-full rounded-2xl border-0 bg-[#123f8d] text-white shadow-[0_14px_30px_rgba(18,63,141,0.30)] transition-all hover:-translate-y-0.5 hover:bg-[#0c2d6b]"
                >
                  {!carregando && <ArrowRight className="h-4 w-4" />}
                  Acessar sistema
                </Button>
              </form>

              <div className="mt-7 flex items-start gap-3 border-t border-slate-100 pt-5">
                <div className="mt-0.5 rounded-lg bg-blue-50 p-1.5 text-[#123f8d]">
                  <ShieldCheck className="h-4 w-4" />
                </div>

                <p className="text-xs leading-5 text-slate-500">
                  Acesso restrito a usuários autorizados da operação Tranziran.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <style jsx global>{`
        .login-grid-bg {
          background-image:
            radial-gradient(circle at center, rgba(17, 64, 143, 0.08) 1px, transparent 1px),
            linear-gradient(to right, rgba(17, 64, 143, 0.03) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(17, 64, 143, 0.03) 1px, transparent 1px);
          background-size: 24px 24px, 80px 80px, 80px 80px;
          background-position: center;
        }
      `}</style>
    </main>
  )
}
