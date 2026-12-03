import Link from 'next/link'
import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileShell } from '@/components/system/mobile/MobileShell'
import { sessaoOperacional } from '@/lib/auth/sessao-operacional'

export default async function MobileSetores() {
  const { filas } = await sessaoOperacional()
  return (
    <MobileShell rotaOrdens="/mobile/setores">
      <MobileHeader title="Setores" subtitle="Ordens de serviço" />
      <div className="space-y-3 p-4">
        {filas.length === 0 && <p>Nenhuma fila setorial autorizada.</p>}
        {filas.map(fila => <Link key={fila.slug} href={fila.href}
          className="flex min-h-12 items-center rounded-lg border bg-white px-4 font-medium">{fila.modulo.nome}</Link>)}
      </div>
    </MobileShell>
  )
}
