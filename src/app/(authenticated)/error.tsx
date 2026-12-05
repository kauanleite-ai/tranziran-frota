'use client'

import { useRouter } from 'next/navigation'
import { Header } from '@/components/layout/Header'

export default function ErpError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()
  return <div className="flex flex-1 flex-col">
    <Header title="Não foi possível carregar esta área" subtitle="A operação não foi concluída." />
    <div className="trz-page-content">
      <section role="alert" className="max-w-xl rounded-lg border border-line bg-white p-5">
        <h2 className="font-semibold text-ink">Dados indisponíveis</h2>
        <p className="mt-2 text-sm text-ink-secondary">Não interprete uma falha de consulta como ausência de registros. Tente carregar novamente ou procure o administrador.</p>
        <button type="button" onClick={() => { router.refresh(); reset() }} className="mt-4 min-h-11 rounded-md bg-navy-900 px-4 font-semibold text-white">Tentar novamente</button>
      </section>
    </div>
  </div>
}
