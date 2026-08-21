import {
  redirect,
} from 'next/navigation'

import {
  resolverPosChecklist,
} from '@/lib/actions/custodia-saida'

import {
  MobileCustodiaSaidaClient,
} from '@/components/mobile/MobileCustodiaSaidaClient'


export default async function Page({
  params,
}: {
  params: Promise<{
    checklistId: string
  }>
}) {

  const {
    checklistId,
  } =
    await params


  const resultado =
    await resolverPosChecklist(
      checklistId
    )


  if (!resultado.precisaCustodia) {

    redirect(
      `/mobile/checklists/${checklistId}`
    )
  }


  return (
    <MobileCustodiaSaidaClient
      preparacao={
        resultado.preparacao
      }
    />
  )
}