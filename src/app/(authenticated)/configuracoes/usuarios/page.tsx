import { Header } from '@/components/layout/Header'
import { listarGestaoUsuarios } from '@/lib/actions/gestao-usuarios'
import { GestaoUsuariosCliente } from './GestaoUsuariosCliente'

export default async function UsuariosPage() {
  const data = await listarGestaoUsuarios()
  return <div className="flex flex-1 flex-col"><Header title="Usuários" subtitle="Cadastro e concessão de acessos por setor" /><GestaoUsuariosCliente data={data} /></div>
}
