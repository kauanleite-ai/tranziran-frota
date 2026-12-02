import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

export const api = 'http://127.0.0.1:56321'
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, api, 'Use o Supabase descartável')
assert.equal(process.env.EMAIL_PROVIDER, 'sandbox')
export const password = process.env.QA_CARRETAS_PASSWORD
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
export const admin = createClient(api, process.env.SUPABASE_SERVICE_ROLE_KEY, options)
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMBApWemVwAAAAASUVORK5CYII=', 'base64')

export function result(response, operation) {
  if (response.error) throw new Error(operation + ': ' + response.error.message)
  return response.data
}

export async function fictitiousUsers() {
  const { users } = result(await admin.auth.admin.listUsers(), 'Listar contas locais')
  assert(users.length > 0 && users.every(user => user.email?.endsWith('@example.invalid')))
  return users
}

export async function login(account) {
  assert(password, 'Preencha QA_CARRETAS_PASSWORD com a senha de teste')
  const client = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, options)
  const { user } = result(await client.auth.signInWithPassword({
    email: account + '@example.invalid', password,
  }), 'Login local ' + account)
  return { client, user: user.id }
}
