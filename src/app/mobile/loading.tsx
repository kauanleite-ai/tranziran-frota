/** Primeira pintura leve enquanto os dados do ambiente mobile chegam. */
export default function MobileLoading() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-5" aria-busy="true" aria-label="Abrindo área mobile">
      <div className="mx-auto max-w-lg space-y-4">
        <div className="h-12 w-48 animate-pulse rounded-md bg-slate-200" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-24 animate-pulse rounded-lg bg-slate-200" />
        </div>
        <div className="h-28 animate-pulse rounded-lg bg-slate-200" />
      </div>
    </main>
  )
}
