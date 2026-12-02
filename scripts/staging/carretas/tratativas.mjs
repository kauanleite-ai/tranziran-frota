import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
const api = 'http://127.0.0.1:56321'
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, api)
assert.equal(process.env.EMAIL_PROVIDER, 'sandbox')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(api, process.env.SUPABASE_SERVICE_ROLE_KEY, options)
const accounts = {
  manutencao_cavalos: 'qa-fluxo-manutencao',
  borracharia: 'qa-fluxo-borracharia',
  manutencao_carretas: 'qa-carretas-oficina',
  frota: 'qa-carretas-frota',
  lavagem: 'qa-carretas-lavagem',
  rastreamento: 'qa-carretas-rastreamento',
}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMBApWemVwAAAAASUVORK5CYII=', 'base64')

function value(result, description) {
  if (result.error) throw new Error(description + ': ' + (result.error.code || result.error.statusCode) + ' ' + result.error.message)
  return result.data
}

async function main() {
  const users = value(await admin.auth.admin.listUsers(), 'Identidades locais').users
  assert(users.every(user => user.email.endsWith('@example.invalid')))
  const vehicles = value(await admin.from('veiculos').select('id,placa').in('placa',['QA26C01','QA26C02','QA26P04','QA26G02','QA26F03']), 'Placas')
  assert.equal(vehicles.length, 5)
  const ids = vehicles.map(vehicle => vehicle.id)
  const orders = value(await admin.from('ordens_trabalho').select('id,numero,veiculo_id,status,modulos(codigo)').in('veiculo_id', ids).order('numero'), 'Fila da matriz')
  const clients = {}
  const counts = {}
  for (const [sector, account] of Object.entries(accounts)) {
    const client = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, options)
    const auth = value(await client.auth.signInWithPassword({
      email: account + '@example.invalid', password: process.env.QA_CARRETAS_PASSWORD,
    }), sector + ' login')
    const visible = value(await client.from('ordens_trabalho').select('id').in('veiculo_id', ids), sector + ' fila')
    assert.deepEqual(visible.map(order => order.id).sort(), orders.filter(order => order.modulos.codigo === sector).map(order => order.id).sort())
    const own = new Set(visible.map(order => order.id))
    const events = value(await client.from('eventos_vida').select('origem_id').in('veiculo_id', ids).eq('origem_tipo','ordem_servico'), sector + ' Linha de Vida')
    assert(events.every(event => own.has(event.origem_id)))
    clients[sector] = { client, user: auth.user.id }
  }

  for (const order of orders) {
    const sector = order.modulos.codigo
    const { client, user } = clients[sector]
    if (order.status === 'concluida') continue
    const evidence = user + '/' + order.id + '/' + randomUUID() + '.png'
    const task = (status, path = null) => client.rpc('registrar_tratativa_os', {
      p_ordem_id: order.id, p_status: status, p_tratativa: 'QA matriz ' + status,
      p_solucao: status === 'resolvida' ? 'Reparo fictício comprovado' : null, p_evidencia_path: path,
    })
    if (order.status === 'aberta') value(await task('em_execucao'), 'Início OS #' + order.numero)
    const rejection = await task('resolvida')
    assert.equal(rejection.error?.code, '23514')
    value(await client.storage.from('os-evidencias').upload(evidence, png, { contentType:'image/png' }), 'Upload OS #' + order.numero)
    value(await task('resolvida', evidence), 'Resolução OS #' + order.numero)
    const readback = value(await client.storage.from('os-evidencias').download(evidence), 'Download OS #' + order.numero)
    assert(Buffer.from(await readback.arrayBuffer()).equals(png))
    value(await task('concluida'), 'Conclusão OS #' + order.numero)
    counts[sector] = (counts[sector] || 0) + 1
  }
  console.log('Tratativas concluídas, com autor setorial, evidência e leitura do Storage: ' + JSON.stringify(counts))
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
