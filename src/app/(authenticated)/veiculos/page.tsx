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


export default async function VeiculosPage() {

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
      .catch(
        () => [
          [],
          [],
          [],
        ]
      )


  return (
    <VeiculosCliente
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