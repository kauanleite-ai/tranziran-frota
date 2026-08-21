import Link from 'next/link'

import {
  ArrowRight,
  RotateCcw,
  Truck,
} from 'lucide-react'

import {
  listarCustodiasAbertasRetorno,
} from '@/lib/actions/custodia-retorno'

import {
  MobileHeader,
} from '@/components/mobile/MobileHeader'

import {
  MobileShell,
} from '@/components/system/mobile/MobileShell'


function formatarData(
  valor: string
) {
  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }
  ).format(
    new Date(valor)
  )
}


export default async function MobileCustodiaRetornoPage() {
  const custodias =
    await listarCustodiasAbertasRetorno()
      .catch(() => [])

  return (
    <MobileShell>
      <div className="min-h-full bg-surface-muted">

        <MobileHeader
          title="Retorno de custódia"
          subtitle={`${custodias.length} equipamento(s) em custódia`}
        />

        <div className="space-y-3 px-4 py-4 pb-6">

          {
            custodias.length === 0
              ? (
                  <section className="rounded-[10px] border border-line bg-white px-5 py-12 text-center">
                    <RotateCcw className="mx-auto h-7 w-7 text-ink-faint" />

                    <p className="mt-3 text-sm font-medium text-ink-secondary">
                      Nenhuma custódia aberta
                    </p>

                    <p className="mt-1 text-xs text-ink-muted">
                      Não há equipamentos aguardando retorno.
                    </p>
                  </section>
                )
              : (
                  <section className="overflow-hidden rounded-[10px] border border-line bg-white">
                    <div className="divide-y divide-line-soft">

                      {
                        custodias.map(
                          (custodia) => (
                            <Link
                              key={
                                custodia.ciclo_id
                              }
                              href={
                                `/mobile/custodia/retorno/${custodia.ciclo_id}`
                              }
                              className="flex min-h-[82px] items-center gap-3 px-4 py-3 active:bg-surface-subtle"
                            >
                              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-navy-50 text-navy-700">
                                <Truck className="h-4 w-4" />
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold tabular text-ink">
                                  {custodia.placa}
                                </p>

                                <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                                  {
                                    custodia
                                      .custodiante_nome ??
                                    'Custodiante não informado'
                                  }

                                  {
                                    custodia.cavalo_placa
                                      ? ` · Cavalo ${custodia.cavalo_placa}`
                                      : ''
                                  }
                                </p>

                                <p className="mt-0.5 text-[10px] tabular text-ink-faint">
                                  Desde {
                                    formatarData(
                                      custodia.aberto_em
                                    )
                                  }

                                  {
                                    custodia.km_saida !== null
                                      ? ` · ${custodia.km_saida.toLocaleString('pt-BR')} km`
                                      : ''
                                  }
                                </p>
                              </div>

                              <ArrowRight className="h-4 w-4 shrink-0 text-ink-faint" />
                            </Link>
                          )
                        )
                      }

                    </div>
                  </section>
                )
          }

          <Link
            href="/mobile/checklists"
            className="flex h-11 items-center justify-center rounded-[8px] border border-line bg-white text-sm font-semibold text-ink"
          >
            Voltar aos checklists
          </Link>

        </div>
      </div>
    </MobileShell>
  )
}