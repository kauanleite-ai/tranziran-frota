import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { createClient } from '@/lib/supabase/server'
import {
  listarDocumentos,
  listarTiposDocumento,
} from '@/lib/actions/documentos'
import { DocumentosCliente } from './DocumentosCliente'

export default async function DocumentosPage() {
  const supabase = await createClient()

  const {
    data: permitido,
    error: permissaoError,
  } = await supabase.rpc(
    'usuario_pode_modulo_codigo',
    {
      p_codigo: 'frota',
      p_acao: 'visualizar',
    }
  )

  if (
    permissaoError ||
    permitido !== true
  ) {
    redirect('/dashboard')
  }

  const [documentos, tipos] =
    await Promise.all([
      listarDocumentos(),
      listarTiposDocumento(),
    ])

  return (
    <div className="flex flex-1 flex-col">
      <Header
        eyebrow="Frota / controle documental"
        title="Central de Documentos"
        subtitle={`${documentos.length} documento(s) controlado(s) · ${tipos.length} tipo(s) configurado(s)`}
      />

      <DocumentosCliente
        documentosIniciais={documentos}
        tipos={tipos}
      />
    </div>
  )
}