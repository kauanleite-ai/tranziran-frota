'use client'

import Image from 'next/image'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import {
  ArrowRight,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileText,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react'

const QUICK_CARDS = [
  {
    title: 'Checklist diário',
    description: 'Execução operacional com rastreabilidade',
    icon: ClipboardCheck,
  },
  {
    title: 'Ocorrências',
    description: 'Tratativa por setor e histórico técnico',
    icon: Wrench,
  },
  {
    title: 'Documentos',
    description: 'Controle de vencimentos e alertas',
    icon: FileText,
  },
]

const STATUS_CARDS = [
  {
    title: 'Frota em movimento',
    value: 'Operação contínua',
    detail: 'Checklists, auditorias e ocorrências integradas',
    icon: Truck,
    delay: '',
  },
  {
    title: 'Gestão segura',
    value: 'Rastreabilidade real',
    detail: 'Evidências, bloqueios e linha de vida do ativo',
    icon: ShieldCheck,
    delay: 'login-float-delay',
  },
]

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

      if (perfil?.perfil === 'motorista' || perfil?.perfil === 'conferente') {
        router.push('/mobile')
        router.refresh()
        return
      }
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <>
      <div className="relative min-h-screen overflow-hidden bg-[#edf3fb]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 login-grid-bg opacity-40" />
          <div className="absolute -left-28 top-12 h-72 w-72 rounded-full bg-[#11408f]/12 blur-3xl" />
          <div className="absolute right-0 top-0 h-[420px] w-[420px] rounded-full bg-[#ff335f]/10 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-60 w-60 rounded-full bg-[#123f8d]/10 blur-3xl" />
        </div>

        <div className="relative flex min-h-screen flex-col lg:flex-row">
          <section className="hidden lg:flex lg:w-[56%] lg:flex-col lg:justify-between overflow-hidden border-r border-white/40 bg-gradient-to-br from-[#0b2c68] via-[#123f8d] to-[#071a3d] p-10 text-white">
            <div className="flex items-center justify-between">
              <div className="rounded-3xl bg-white px-5 py-4 shadow-[0_20px_50px_rgba(0,0,0,0.18)]">
                <Image
                  src="/branding/logo-tranziran.png"
                  alt="Tranziran"
                  width={210}
                  height={52}
                  priority
                  className="h-10 w-auto object-contain"
                />
              </div>

              <div className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-white/85 backdrop-blur">
                Registro de Vida da Frota
              </div>
            </div>

            <div className="relative z-10 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-white/85 backdrop-blur">
                Tranziran Frota • Plataforma Operacional
              </div>

              <h1 className="mt-6 text-5xl font-bold leading-[1.08]">
                Controle total da frota,
                <span className="block text-white/90">
                  da inspeção ao histórico completo do veículo.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-lg leading-8 text-blue-100/90">
                Um ambiente unificado para checklist, auditoria, ocorrências,
                documentos e linha de vida do ativo, com rastreabilidade por
                setor e visão operacional da frota.
              </p>
            </div>

            <div className="relative z-10">
              <div className="grid grid-cols-12 gap-4">
                <div className="login-float login-shimmer col-span-7 rounded-[30px] border border-white/15 bg-white/10 p-5 shadow-[0_35px_70px_rgba(0,0,0,0.20)] backdrop-blur-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-[0.24em] text-white/75">
                      Operação em movimento
                    </span>

                    <span className="rounded-full border border-emerald-300/30 bg-emerald-400/15 px-3 py-1 text-[11px] font-semibold text-emerald-100">
                      Online
                    </span>
                  </div>

                  <div className="mt-5 rounded-[24px] bg-[#08152f]/70 p-5">
                    <div className="flex items-center gap-4">
                      <div className="rounded-2xl bg-white/10 p-3">
                        <Truck className="h-6 w-6 text-white" />
                      </div>

                      <div>
                        <p className="text-sm font-semibold text-white">
                          Operação integrada Tranziran
                        </p>
                        <p className="text-sm text-blue-100/75">
                          Checklist, tratativas e controle documental
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-3 gap-3">
                      {QUICK_CARDS.map((item) => {
                        const Icon = item.icon

                        return (
                          <div
                            key={item.title}
                            className="rounded-2xl border border-white/10 bg-white/5 p-3"
                          >
                            <Icon className="h-4 w-4 text-white/90" />
                            <p className="mt-3 text-sm font-semibold text-white">
                              {item.title}
                            </p>
                            <p className="mt-1 text-xs leading-5 text-blue-100/70">
                              {item.description}
                            </p>
                          </div>
                        )
                      })}
                    </div>

                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-white/60">
                        <span>Fluxo operacional</span>
                        <span>Em execução</span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-white/10">
                        <div className="login-progress h-full rounded-full bg-gradient-to-r from-[#ff335f] via-white to-[#4ea1ff]" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-span-5 space-y-4">
                  {STATUS_CARDS.map((item) => {
                    const Icon = item.icon

                    return (
                      <div
                        key={item.title}
                        className={`rounded-[26px] border border-white/15 bg-white/10 p-5 shadow-[0_25px_50px_rgba(0,0,0,0.18)] backdrop-blur-xl ${item.delay}`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="rounded-2xl bg-white/10 p-3">
                            <Icon className="h-5 w-5 text-white" />
                          </div>

                          <div className="h-2.5 w-2.5 rounded-full bg-[#ff335f] login-pulse" />
                        </div>

                        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.24em] text-blue-100/70">
                          {item.title}
                        </p>

                        <p className="mt-2 text-2xl font-bold text-white">
                          {item.value}
                        </p>

                        <p className="mt-2 text-sm leading-6 text-blue-100/75">
                          {item.detail}
                        </p>
                      </div>
                    )
                  })}

                  <div className="rounded-[26px] border border-white/15 bg-gradient-to-br from-[#143f89] to-[#0a285f] p-5 shadow-[0_25px_50px_rgba(0,0,0,0.18)]">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-blue-100/70">
                      Setores conectados
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {[
                        'Frota',
                        'Checklist',
                        'Ocorrências',
                        'Documentos',
                        'Auditoria',
                      ].map((label) => (
                        <span
                          key={label}
                          className="rounded-full border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white/90"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="absolute -bottom-6 left-12 right-12 h-20 rounded-full bg-[#081e49]/40 blur-3xl" />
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
                    Acesse o sistema da Tranziran para acompanhar a rotina da
                    frota, checklists, documentos e tratativas operacionais.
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

                <div className="mt-8 grid grid-cols-3 gap-3">
                  {[
                    'Frota',
                    'Checklist',
                    'Documentos',
                  ].map((item) => (
                    <div
                      key={item}
                      className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-center"
                    >
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                        {item}
                      </p>
                    </div>
                  ))}
                </div>

                <p className="mt-6 text-center text-xs leading-5 text-slate-500">
                  Plataforma operacional da Tranziran para controle de veículos,
                  motoristas, inspeções e histórico técnico da frota.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      <style jsx global>{`
        @keyframes loginFloat {
          0%, 100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-10px);
          }
        }

        @keyframes loginPulse {
          0%, 100% {
            transform: scale(1);
            opacity: 0.8;
          }
          50% {
            transform: scale(1.18);
            opacity: 1;
          }
        }

        @keyframes loginShimmer {
          0% {
            transform: translateX(-120%);
          }
          100% {
            transform: translateX(180%);
          }
        }

        @keyframes loginProgress {
          0% {
            width: 38%;
          }
          50% {
            width: 78%;
          }
          100% {
            width: 54%;
          }
        }

        .login-grid-bg {
          background-image:
            radial-gradient(circle at center, rgba(17, 64, 143, 0.08) 1px, transparent 1px),
            linear-gradient(to right, rgba(17, 64, 143, 0.03) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(17, 64, 143, 0.03) 1px, transparent 1px);
          background-size: 24px 24px, 80px 80px, 80px 80px;
          background-position: center;
        }

        .login-float {
          animation: loginFloat 6s ease-in-out infinite;
        }

        .login-float-delay {
          animation: loginFloat 7s ease-in-out infinite;
        }

        .login-pulse {
          animation: loginPulse 2.8s ease-in-out infinite;
        }

        .login-progress {
          animation: loginProgress 4.6s ease-in-out infinite;
        }

        .login-shimmer {
          position: relative;
          overflow: hidden;
        }

        .login-shimmer::after {
          content: '';
          position: absolute;
          inset: 0;
          width: 35%;
          transform: translateX(-120%);
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.14),
            transparent
          );
          animation: loginShimmer 4s ease-in-out infinite;
        }
      `}</style>
    </>
  )
}
