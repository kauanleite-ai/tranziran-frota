import { listarChecklists, listarVeiculosSemChecklistBase } from '@/lib/actions/checklists'
import { Header } from '@/components/layout/Header'
import { ChecklistsCliente } from './ChecklistsCliente'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { perfilSolicitante } from '@/lib/entrada-erp'

export default async function ChecklistsPage() {
  const supabase = await createClient()
  const [checklists, veiculosPendentes, perfil] = await Promise.all([
    listarChecklists().catch(() => []),
    listarVeiculosSemChecklistBase().catch(() => []),
    supabase.rpc('get_user_perfil'),
  ])

  return (
    <div className="flex-1 flex flex-col">
      <Header
        title="Checklists"
        subtitle={`${checklists.length} checklist(s) registrado(s)`}
      />
      {perfilSolicitante(perfil.data) && <Link className="mx-6 mt-4 font-semibold text-navy-700 underline"
        href="/checklists/solicitacoes">Acompanhar OS solicitadas</Link>}
      <ChecklistsCliente
        checklistsIniciais={checklists as never}
        veiculosPendentes={veiculosPendentes as never}
      />
    </div>
  )
}
