import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { Card } from '@/components/ui/Card'
import { TabelaOrdensSetor } from '@/components/operacional/PainelSetorOperacional'
import { carregarOrdensComProblema } from '@/lib/actions/setores-operacionais'
import { obterAcessoModulo } from '@/lib/auth/modulos'

export default async function ManutencaoLevesOSPage() {
  const acesso = await obterAcessoModulo('manutencao_leves', 'visualizar')
  if (!acesso) redirect('/dashboard')

  const ordens = await carregarOrdensComProblema(acesso.modulo.id)

  return (
    <div className="flex flex-1 flex-col">
      <Header title="Ordens de Serviço — Manutenção de Leves" />
      <div className="flex-1 p-6">
        <Card>
          <div className="p-5">
            <TabelaOrdensSetor ordens={ordens.map(ordem => ({
              ...ordem, titulo: ordem.problema, descricao: null,
            }))} />
          </div>
        </Card>
      </div>
    </div>
  )
}
