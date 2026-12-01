/** Feedback visual imediato nas rotas dinamicas do painel. */
export default function PainelLoading() {
  return (
    <main className="flex min-h-[40vh] flex-1 flex-col gap-4 bg-slate-50 px-5 py-6" aria-busy="true" aria-label="Preparando pagina">
      <div className="h-7 w-52 animate-pulse rounded-md bg-slate-200" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="h-24 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-24 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-24 animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-40 animate-pulse rounded-lg bg-slate-200" />
    </main>
  )
}
