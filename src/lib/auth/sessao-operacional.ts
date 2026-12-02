import 'server-only'

import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { carregarAcessoERP } from '@/lib/auth/entrada-erp'
import { perfilSolicitante } from '@/lib/entrada-erp'

export async function sessaoOperacional() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data, error } = await supabase.from('usuarios_perfis')
    .select('perfil').eq('user_id', user.id).eq('ativo', true).maybeSingle()
  if (error) throw new Error('Não foi possível consultar o seu perfil.')
  if (!data) notFound()
  const acesso = await carregarAcessoERP(supabase, user.id, data.perfil)
  return { ...acesso, perfil: data.perfil, supabase }
}

export async function exigirSetorMobile(slug: string) {
  const sessao = await sessaoOperacional()
  const fila = sessao.filas.find(item => item.slug === slug)
  if (!fila) notFound()
  return { ...sessao, fila }
}

export async function exigirSolicitanteOS() {
  const sessao = await sessaoOperacional()
  if (!perfilSolicitante(sessao.perfil) || !sessao.codigos.includes('checklist')) notFound()
}
