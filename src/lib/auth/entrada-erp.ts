import type { SupabaseClient } from '@supabase/supabase-js'
import { perfilSolicitante, SETORES_OPERACIONAIS, setoresOperacionaisAutorizados } from '@/lib/entrada-erp'

export async function carregarAcessoERP(supabase: SupabaseClient, userId: string, perfil: string) {
  const [catalogo, grants] = await Promise.all([
    supabase.from('modulos').select('id,codigo,nome,setor_id,ativo').eq('ativo', true),
    supabase.from('usuario_modulos').select('modulo_id,ativo,pode_visualizar,pode_editar,pode_aprovar')
      .eq('user_id', userId).eq('ativo', true).eq('pode_visualizar', true),
  ])
  if (catalogo.error || grants.error) {
    return { codigos: [], filas: [] }
  }
  const ids = new Set(grants.data.map(grant => grant.modulo_id))
  const permitidos: string[] = []
  if (perfil !== 'admin' && perfil !== 'motorista' && !perfilSolicitante(perfil)) {
    const operacionais = new Set<string>(Object.values(SETORES_OPERACIONAIS).map(fila => fila.codigo))
    const setorIds = [...new Set(catalogo.data.flatMap(modulo =>
      ids.has(modulo.id) && operacionais.has(modulo.codigo) && modulo.setor_id ? [modulo.setor_id] : []))]
    const autorizados = await Promise.all(setorIds.map(async setorId => {
      const { data } = await supabase.rpc('usuario_tem_setor_operacional_os', { p_setor_id: setorId })
      return data === true ? setorId : null
    }))
    permitidos.push(...autorizados.filter(setorId => setorId !== null))
  }
  return {
    codigos: catalogo.data.filter(modulo => perfil === 'admin' || ids.has(modulo.id)).map(modulo => modulo.codigo),
    filas: setoresOperacionaisAutorizados(perfil, catalogo.data, grants.data, permitidos),
  }
}
