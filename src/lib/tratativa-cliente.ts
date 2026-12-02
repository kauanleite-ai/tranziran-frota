import { registrarTratativaOS } from '@/lib/actions/os-operacional'
import { createClient } from '@/lib/supabase/client'
import type { StatusOSDetalhe } from '@/types/os-operacional'

export const TIPOS_EVIDENCIA_OS = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
} as const

async function assinatura(dados: BufferSource) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', dados)),
    byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function enviarTratativaOS(
  input: { ordemId: string; status: StatusOSDetalhe; tratativa: string; solucao: string },
  evidencia: File | null,
) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Entre novamente para registrar a tratativa.')
  const arquivo = input.status === 'resolvida' ? evidencia : null
  const extensao = arquivo && TIPOS_EVIDENCIA_OS[arquivo.type as keyof typeof TIPOS_EVIDENCIA_OS]
  if (input.status === 'resolvida' && (!arquivo || !extensao || !arquivo.size || arquivo.size > 10 * 1024 * 1024)) {
    throw new Error('Anexe uma foto JPEG, PNG ou WebP, ou um PDF de até 10 MB.')
  }
  const fingerprint = await assinatura(new TextEncoder().encode(JSON.stringify([
    input.status, input.tratativa.trim(), input.solucao.trim(),
    arquivo?.type, arquivo ? await assinatura(await arquivo.arrayBuffer()) : null,
  ])))
  const chave = `trz:tratativa:${user.id}:${input.ordemId}:${fingerprint}`
  const operacaoId = sessionStorage.getItem(chave) ?? crypto.randomUUID()
  sessionStorage.setItem(chave, operacaoId)

  let evidenciaPath: string | undefined
  if (arquivo) {
    const caminho = `${user.id}/${input.ordemId}/${operacaoId}.${extensao}`
    const { error } = await supabase.storage.from('os-evidencias').upload(caminho, arquivo, {
      contentType: arquivo.type, upsert: false,
    })
    if (error && (!('statusCode' in error) || String(error.statusCode) !== '409')) {
      throw new Error('Não foi possível confirmar o envio da evidência. Tente novamente.')
    }
    evidenciaPath = caminho
  }
  const resultado = await registrarTratativaOS({ ...input, operacaoId, evidenciaPath })
  if (!resultado.ok) {
    // O banco rejeitou a operação. O Storage impede excluir evidência já associada a uma resolução.
    if (evidenciaPath) await supabase.storage.from('os-evidencias').remove([evidenciaPath])
    sessionStorage.removeItem(chave)
    throw new Error(resultado.erro)
  }
  sessionStorage.removeItem(chave)
}
