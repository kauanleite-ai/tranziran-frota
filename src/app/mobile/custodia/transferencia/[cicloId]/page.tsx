import Link from 'next/link'

import {
  prepararTransferenciaCustodia,
  type PreparacaoTransferenciaCustodia,
} from '@/lib/actions/custodia-transferencia'

import {
  MobileCustodiaTransferenciaClient,
} from '@/components/mobile/MobileCustodiaTransferenciaClient'


type Carregamento =
  | {
      ok: true
      preparacao: PreparacaoTransferenciaCustodia
    }
  | {
      ok: false
      mensagem: string
    }


async function carregar(
  cicloId: string
): Promise<Carregamento> {
  try {
    const preparacao =
      await prepararTransferenciaCustodia(
        cicloId
      )

    return {
      ok: true,
      preparacao,
    }
  } catch (error) {
    return {
      ok: false,

      mensagem:
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar a custódia.',
    }
  }
}


export default async function Page({
  params,
}: {
  params: Promise<{
    cicloId: string
  }>
}) {
  const {
    cicloId,
  } = await params


  const resultado =
    await carregar(
      cicloId
    )


  if (!resultado.ok) {
    return (
      <main className="min-h-[100dvh] bg-surface-muted px-4 py-6">

        <section className="mx-auto max-w-lg rounded-[10px] border border-red-200 bg-white p-5">

          <h1 className="text-base font-semibold text-red-800">
            Transferência indisponível
          </h1>

          <p className="mt-2 text-sm text-ink-muted">
            {resultado.mensagem}
          </p>

          <Link
            href="/mobile/custodia/transferencia"
            className="mt-5 flex h-11 items-center justify-center rounded-[8px] bg-navy-700 text-sm font-semibold text-white"
          >
            Voltar
          </Link>

        </section>

      </main>
    )
  }


  return (
    <MobileCustodiaTransferenciaClient
      preparacao={
        resultado.preparacao
      }
    />
  )
}