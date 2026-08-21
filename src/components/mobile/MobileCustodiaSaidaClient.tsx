'use client'

import {
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from 'lucide-react'

import {
  concluirCustodiaSaida,
  type CustodiaSaidaData,
} from '@/lib/actions/custodia-saida'

import {
  useToast,
} from '@/components/ui/Toast'


export function MobileCustodiaSaidaClient({
  preparacao,
}: {
  preparacao: CustodiaSaidaData
}) {

  const router =
    useRouter()

  const {
    success,
    error: toastError,
  } =
    useToast()

  const [
    cavaloId,
    setCavaloId,
  ] =
    useState('')

  const [
    observacao,
    setObservacao,
  ] =
    useState('')

  const [
    salvando,
    setSalvando,
  ] =
    useState(false)

  const [
    concluida,
    setConcluida,
  ] =
    useState(
      preparacao.custodiaJaAberta
    )


  async function confirmar() {

    if (
      preparacao.exigeCavalo &&
      !cavaloId
    ) {

      toastError(
        'Selecione o cavalo que está retirando a P4.'
      )

      return
    }


    setSalvando(true)


    try {

      await concluirCustodiaSaida({
        checklistId:
          preparacao.checklistId,

        cavaloId:
          preparacao.exigeCavalo
            ? cavaloId
            : null,

        observacao:
          observacao ||
          undefined,
      })


      setConcluida(true)

      success(
        'Custódia aberta e baseline registrado.'
      )

    }
    catch (err) {

      toastError(
        err instanceof Error
          ? err.message
          : 'Erro ao abrir custódia.'
      )
    }
    finally {

      setSalvando(false)
    }
  }


  if (concluida) {

    return (
      <main className="min-h-[100dvh] bg-surface-muted px-4 py-6">

        <section className="mx-auto max-w-lg rounded-[12px] border border-line bg-white p-5">

          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-7 w-7" />
          </div>

          <h1 className="mt-4 text-center text-lg font-semibold text-ink">
            Custódia aberta
          </h1>

          <p className="mt-2 text-center text-sm text-ink-muted">
            O estado de saída foi congelado como baseline imutável.
          </p>

          <button
            type="button"
            onClick={() =>
              router.replace(
                `/mobile/checklists/${preparacao.checklistId}`
              )
            }
            className="mt-6 h-12 w-full rounded-[8px] bg-navy-700 text-sm font-semibold text-white"
          >
            Ver checklist
          </button>

        </section>

      </main>
    )
  }


  return (
    <main className="min-h-[100dvh] bg-surface-muted px-4 py-5 pb-28">

      <section className="mx-auto max-w-lg space-y-3">

        <div className="rounded-[10px] border border-line bg-white p-4">

          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
            Saída do equipamento
          </p>

          <h1 className="mt-1 text-lg font-semibold text-ink">
            Abrir custódia
          </h1>

          <p className="mt-1 text-xs text-ink-muted">
            {preparacao.contextoNome}
          </p>

        </div>


        <div className="rounded-[10px] border border-line bg-white p-4">

          <dl className="space-y-3 text-sm">

            <div>
              <dt className="text-xs text-ink-muted">
                Equipamento
              </dt>

              <dd className="font-semibold text-ink">
                {preparacao.placa}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-ink-muted">
                Custodiante
              </dt>

              <dd className="font-semibold text-ink">
                {preparacao.motoristaNome}
              </dd>
            </div>

            {
              preparacao.km !== null &&
              !preparacao.exigeCavalo && (

                <div>
                  <dt className="text-xs text-ink-muted">
                    KM de saída
                  </dt>

                  <dd className="font-semibold text-ink">
                    {preparacao.km.toLocaleString('pt-BR')} km
                  </dd>
                </div>
              )
            }

          </dl>

        </div>


        {
          preparacao.exigeCavalo && (

            <div className="rounded-[10px] border border-line bg-white p-4">

              <label className="text-xs font-semibold text-ink">
                Cavalo que está retirando a P4
              </label>

              <select
                value={cavaloId}
                onChange={
                  event =>
                    setCavaloId(
                      event.target.value
                    )
                }
                className="mt-2 h-12 w-full rounded-[8px] border border-line bg-white px-3 text-sm"
              >

                <option value="">
                  Selecione
                </option>

                {
                  preparacao.cavalos.map(
                    cavalo => (

                      <option
                        key={cavalo.id}
                        value={cavalo.id}
                      >
                        {cavalo.placa}
                        {
                          cavalo.codigo_frota
                            ? ` · Frota ${cavalo.codigo_frota}`
                            : ''
                        }
                      </option>
                    )
                  )
                }

              </select>

              {
                preparacao.cavalos.length === 0 && (

                  <p className="mt-2 text-xs text-amber-700">
                    Nenhum veículo com perfil explícito Cavalo foi encontrado.
                  </p>
                )
              }

            </div>
          )
        }


        <div className="rounded-[10px] border border-line bg-white p-4">

          <label className="text-xs font-semibold text-ink">
            Observação da saída
          </label>

          <textarea
            rows={3}
            value={observacao}
            onChange={
              event =>
                setObservacao(
                  event.target.value
                )
            }
            placeholder="Opcional"
            className="mt-2 w-full resize-none rounded-[8px] border border-line p-3 text-sm"
          />

        </div>


        <div className="rounded-[10px] border border-blue-200 bg-blue-50 p-4">

          <div className="flex gap-3">

            <ShieldCheck className="h-5 w-5 shrink-0 text-blue-700" />

            <p className="text-xs leading-5 text-blue-950">
              O checklist concluído será congelado como estado de referência da custódia.
            </p>

          </div>

        </div>

      </section>


      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white p-4">

        <button
          type="button"
          disabled={
            salvando ||
            (
              preparacao.exigeCavalo &&
              (
                !cavaloId ||
                preparacao.cavalos.length === 0
              )
            )
          }
          onClick={confirmar}
          className="h-12 w-full rounded-[8px] bg-navy-700 text-sm font-semibold text-white disabled:opacity-50"
        >

          {
            salvando
              ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Registrando...
                  </span>
                )
              : 'Confirmar saída e abrir custódia'
          }

        </button>

      </div>

    </main>
  )
}