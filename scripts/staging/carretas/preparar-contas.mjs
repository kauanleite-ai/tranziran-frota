import { createClient } from '@supabase/supabase-js'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
if (url !== 'http://127.0.0.1:56321' || process.env.EMAIL_PROVIDER !== 'sandbox') throw new Error('Destino descartável esperado')
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY)
async function main() {
  const { data, error } = await admin.auth.admin.listUsers()
  if (error || data.users.some(usuario => !usuario.email.endsWith('@example.invalid'))) throw new Error('Contas inesperadas')
  for (const papel of ['gestor', 'oficina', 'frota', 'lavagem', 'rastreamento']) {
    const email = 'qa-carretas-' + papel + '@example.invalid'
    if (data.users.some(u => u.email === email)) continue
    const { error } = await admin.auth.admin.createUser({ email, password: process.env.QA_CARRETAS_PASSWORD, email_confirm: true })
    if (error) throw new Error('Falha ao criar conta fictícia ' + papel)
  }
  console.log('Cinco perfis fictícios prontos para configuração')
}
main().catch(e => { console.error(e.message); process.exitCode = 1 })
