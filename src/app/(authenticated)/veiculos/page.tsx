import {
  listarVeiculos,
} from '@/lib/actions/veiculos'

import {
  listarEmpresas,
  listarUnidades,
} from '@/lib/actions/empresas'

import {
  VeiculosCliente,
} from './VeiculosCliente'


export default async function VeiculosPage({ searchParams }: { searchParams: Promise<{ status?: string; checklist?: string }> }) {
  const params = await searchParams
  const statusInicial = params.status === 'ativo' ? 'ativo' : ''
  const checklistInicial = params.checklist === 'pendente' ? 'pendente' : ''

  const [
    veiculos,
    empresas,
    unidades,
  ] =
    await Promise.all([
      listarVeiculos(),
      listarEmpresas(),
      listarUnidades(),
    ])



  return (
    <VeiculosCliente
      key={`${statusInicial}:${checklistInicial}`}
      statusInicial={statusInicial}
      checklistInicial={checklistInicial}
      veiculosIniciais={
        veiculos as never
      }
      empresas={
        empresas as never
      }
      unidades={
        unidades as never
      }
    />
  )
}