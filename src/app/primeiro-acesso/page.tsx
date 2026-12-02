import type { Metadata } from 'next'
import { PrimeiraSenhaForm } from './PrimeiraSenhaForm'

export const metadata: Metadata = {
  title: 'Primeiro acesso | Tranziran Checklist',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
}

export default function PrimeiroAcessoPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 p-4">
      <section className="w-full max-w-md space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <header className="space-y-2">
          <p className="text-sm font-medium text-slate-600">Tranziran Checklist</p>
          <h1 className="text-2xl font-semibold text-slate-900">Defina sua senha</h1>
        </header>
        <PrimeiraSenhaForm />
      </section>
    </main>
  )
}
