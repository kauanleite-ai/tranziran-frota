'use server'

import { createClient } from '@supabase/supabase-js'
import { concluirConvite } from '@/lib/primeiro-acesso'

export async function definirPrimeiraSenha(form: FormData) {
  const auth = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  ).auth

  try {
    return await concluirConvite({
      token: String(form.get('token') ?? ''),
      senha: String(form.get('senha') ?? ''),
      confirmar: String(form.get('confirmar') ?? ''),
    }, {
      verificar: async (token) => {
        const { data, error } = await auth.verifyOtp({ token_hash: token, type: 'invite' })
        return !error && !!data.session
      },
      atualizar: async (password) => {
        const { error } = await auth.updateUser({ password })
        return !error
      },
    })
  } catch {
    return { ok: false as const, erro: 'Não foi possível concluir o acesso. Solicite ajuda ao administrador.' }
  }
}
