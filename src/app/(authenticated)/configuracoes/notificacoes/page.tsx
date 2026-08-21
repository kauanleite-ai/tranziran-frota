import {
  Header,
} from '@/components/layout/Header'

import {
  carregarConfiguracaoNotificacoes,
} from '@/lib/actions/notificacoes'

import {
  NotificacoesCliente,
} from './NotificacoesCliente'


export default async function
NotificacoesPage() {

  const dados =
    await carregarConfiguracaoNotificacoes()


  return (
    <div className="flex flex-1 flex-col">
      <Header
        title="Notificações"
        subtitle="Destinatários e histórico de comunicação das Ordens de Serviço"
      />

      <NotificacoesCliente
        dados={dados}
      />
    </div>
  )
}