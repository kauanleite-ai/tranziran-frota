import {
  redirect,
} from 'next/navigation'

import {
  Header,
} from '@/components/layout/Header'

import {
  Card,
} from '@/components/ui/Card'

import {
  FilaCarretas,
} from '@/components/operacional/FilaCarretas'

import {
  carregarOrdensComProblema,
} from '@/lib/actions/setores-operacionais'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'

import { createClient } from '@/lib/supabase/server'

export default async function
ManutencaoCarretasOSPage() {

  const acesso =
    await obterAcessoModulo(
      'manutencao_carretas',
      'visualizar'
    )


  if (!acesso) {
    redirect('/dashboard')
  }


  const supabase = await createClient()
  const [ordens, gestor, setor] = await Promise.all([
    carregarOrdensComProblema(acesso.modulo.id),
    obterAcessoModulo('manutencao_carretas', 'aprovar'),
    supabase.rpc('usuario_tem_setor_operacional_os', { p_setor_id: acesso.modulo.setor_id }),
  ])
  const podeGerir = Boolean(gestor && (acesso.perfil === 'admin' || setor.data === true))


  return (
    <div className="flex flex-1 flex-col">

      <Header
        title="Ordens de Serviço — Carretas"
        subtitle="Consulta das pendências encaminhadas à manutenção de carretas"
      />

      <div className="flex-1 p-6">

        <Card>
          <div className="p-5">

            <FilaCarretas ordens={ordens} podeGerir={podeGerir} />

          </div>
        </Card>

      </div>

    </div>
  )
}
