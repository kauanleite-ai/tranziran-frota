import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

import {
  BellRing,
  ChevronRight,
  Users,
} from 'lucide-react'

import {
  listarEmpresas,
  listarUnidades,
} from '@/lib/actions/empresas'

import {
  Header,
} from '@/components/layout/Header'

import {
  ConfiguracoesCliente,
} from './ConfiguracoesCliente'


export default async function
ConfiguracoesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil, error: perfilError } = await supabase.from('usuarios_perfis').select('perfil, ativo').eq('user_id', user.id).single()
  if (perfilError) throw new Error('Não foi possível consultar o perfil de acesso.')
  if (!perfil?.ativo) redirect('/login')
  const isAdmin = perfil.perfil === 'admin'

  const [
    empresas,
    unidades,
  ] =
    isAdmin ? await Promise.all([
      listarEmpresas(),

      listarUnidades(),
    ]) : [[], []]


  return (
    <div className="flex flex-1 flex-col">

      <Header
        title="Configurações"
        subtitle="Usuários e parâmetros do sistema"
      />


      <div className="px-6 pt-6">
        <Link href="/configuracoes/usuarios" className="mb-3 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-4 hover:bg-slate-50">
          <span className="flex items-center gap-3"><Users className="h-5 w-5 text-blue-700" /><span><span className="block text-sm font-semibold">Usuários</span><span className="text-xs text-slate-500">Cadastre usuários dentro do seu escopo de acesso.</span></span></span><ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>

        {isAdmin && <>

        <Link
          href="/configuracoes/notificacoes"
          className="
            group flex items-center
            justify-between gap-4
            rounded-xl border
            border-blue-100
            bg-blue-50/60
            px-4 py-4
            transition-all
            hover:border-blue-200
            hover:bg-blue-50
          "
        >

          <div className="
            flex items-center gap-3
          ">

            <div className="
              flex h-10 w-10
              items-center justify-center
              rounded-lg bg-blue-100
              text-blue-700
            ">
              <BellRing className="h-5 w-5" />
            </div>


            <div>
              <div className="
                text-sm font-semibold
                text-slate-900
              ">
                Notificações e e-mails
              </div>

              <div className="
                mt-0.5 text-xs
                text-slate-500
              ">
                Configure destinatários por módulo,
                empresa, unidade e evento da OS.
              </div>
            </div>

          </div>


          <ChevronRight className="
            h-5 w-5 text-slate-400
            transition-transform
            group-hover:translate-x-0.5
            group-hover:text-blue-600
          " />

        </Link>
        <Link
          href="/configuracoes/perfis-checklist"
          className="
            group mt-3 flex items-center
            justify-between gap-4
            rounded-xl border
            border-emerald-100
            bg-emerald-50/60
            px-4 py-4
            transition-all
            hover:border-emerald-200
            hover:bg-emerald-50
          "
        >

          <div className="flex items-center gap-3">

            <div className="
              flex h-10 w-10
              items-center justify-center
              rounded-lg
              bg-emerald-100
              text-xs font-bold
              text-emerald-700
            ">
              PF
            </div>


            <div>

              <div className="
                text-sm font-semibold
                text-slate-900
              ">
                Perfis de Checklist
              </div>


              <div className="
                mt-0.5 text-xs
                text-slate-500
              ">
                Configure explicitamente qual perfil e template pertence a cada veículo.
              </div>

            </div>

          </div>


          <ChevronRight className="
            h-5 w-5
            text-slate-400
            transition-transform
            group-hover:translate-x-0.5
            group-hover:text-emerald-600
          " />

        </Link>

        </>}
      </div>


      {isAdmin && <ConfiguracoesCliente
        empresas={empresas as never}
        unidades={unidades as never}
      />}

    </div>
  )
}
