import { notFound } from 'next/navigation'
import { listarGestaoUsuarios, podeGerenciarUsuariosMobile } from '@/lib/actions/gestao-usuarios'
import { GestaoUsuariosCliente } from '@/app/(authenticated)/configuracoes/usuarios/GestaoUsuariosCliente'

export default async function MobileUsuariosPage() {
  if (!await podeGerenciarUsuariosMobile()) notFound()
  const data = await listarGestaoUsuarios()
  return <div className="min-h-screen bg-slate-50"><GestaoUsuariosCliente data={data} mobile /></div>
}
