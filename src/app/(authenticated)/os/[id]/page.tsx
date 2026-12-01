import {
  notFound,
} from 'next/navigation'

import {
  Header,
} from '@/components/layout/Header'

import {
  DetalheOSCliente,
} from '@/components/operacional/DetalheOSCliente'

import {
  carregarDetalheOS,
} from '@/lib/actions/os-operacional'


type PageProps = {
  params:
    Promise<{
      id: string
    }>
}


export default async function
OrdemServicoDetalhePage({
  params,
}: PageProps) {

  const {
    id,
  } =
    await params


  const dados =
    await carregarDetalheOS(
      id
    )


  if (!dados) {
    notFound()
  }


  return (
    <div className="
      flex flex-1 flex-col
    ">

      <Header
        title={
          `OS #${String(
            dados.ordem.numero
          ).padStart(
            6,
            '0'
          )}`
        }
        subtitle={
          `${dados.modulo.nome} · ${
            dados.veiculo?.placa ??
            'Veículo'
          }`
        }
      />


      <div className="
        flex-1 p-6
      ">

        <DetalheOSCliente
          key={`${dados.ordem.id}:${dados.ordem.status}`}
          dados={dados}
        />

      </div>

    </div>
  )
}
