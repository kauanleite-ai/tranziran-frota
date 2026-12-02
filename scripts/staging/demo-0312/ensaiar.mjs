import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { admin, fictitiousUsers, login, password, png, result } from './local.mjs'

const vehiclePlates = ['BRQ-2C51', 'LMT-2I16', 'RJK-2D39', 'SRT-2F12', 'SRV-3C01']
const driversOnly = new Set(['Cama (Carro Batedor)', 'Cones (Batedor)', 'Bandeirolas (Batedor)'])
const informative = new Set(['Documentos', 'Licenças / Autorizações', 'CTF', 'CRLV', 'CNH',
  'Documento', 'Laudo de Vistoria', 'Permissão do Porto'])
const tireItems = new Set(['Pneus em uso', 'Pneu do estepe'])
const contexts = { cavalo: 'rotina', carreta_p4: 'rotina', veiculo_leve_gol: 'rotina', veiculo_leve_fiorino: 'rotina' }
const team = {
  manutencao_cavalos: 'qa-fluxo-manutencao',
  borracharia: 'qa-fluxo-borracharia',
  manutencao_carretas: 'qa-carretas-oficina',
  frota: 'qa-carretas-frota',
  lavagem: 'qa-carretas-lavagem',
  rastreamento: 'qa-carretas-rastreamento',
  manutencao_leves: 'qa-demo-leves',
}

function testId(value) {
  const hex = createHash('sha256').update(value).digest('hex')
  return hex.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

async function photo(client, bucket, path) {
  const uploaded = await client.storage.from(bucket).upload(path, png, { contentType: 'image/png' })
  if (uploaded.error?.statusCode !== '409') result(uploaded, 'Upload de evidência de teste')
  const evidence = result(await client.storage.from(bucket).download(path), 'Abertura da evidência')
  assert(Buffer.from(await evidence.arrayBuffer()).equals(png))
}

function expectedSector(profile, item, currentRoute) {
  if (profile === 'carreta_p4') return 'manutencao_carretas'
  if (profile.startsWith('veiculo_leve_')) return tireItems.has(item) ? 'borracharia' : 'manutencao_leves'
  return currentRoute
}

async function operation(vehicle, run, actor) {
  const profile = vehicle.perfil.codigo
  const model = vehicle.perfil.template.versao_atual_id
  const categories = result(await admin.from('checklist_categorias')
    .select('id,checklist_items(id,nome,ativo,tipo_detalhamento)').eq('template_version_id', model).eq('ativo', true), 'Versão do checklist')
  const items = categories.flatMap(group => group.checklist_items).filter(item => item.ativo)
  const ids = items.map(item => item.id)
  const rules = result(await admin.from('regras_roteamento').select('item_id,modulo:modulos(codigo)')
    .in('item_id', ids).eq('ativo', true).eq('gerar_ordem', true).eq('resposta_gatilho', 'nao_ok'), 'Catálogo de destinos')
  const links = result(await admin.from('checklist_item_defeitos').select('item_id,defeito_id,ordem,defeito:manutencao_defeitos(ativo)')
    .in('item_id', ids).eq('ativo', true).order('ordem').order('defeito_id'), 'Defeitos possíveis')

  const selected = run.startsWith('impressao') ? new Set(['Assoalho','Lonas de Freio','Mangueiras'])
    : run === 'demonstracao' && profile === 'carreta_p4' ? new Set(['Assoalho','Lonas de Freio','Mangueiras'])
      : run === 'demonstracao' ? new Set(['Pneus em uso','Rodas (Condições / Parafusos)']) : null
  const expected = []
  const skipped = []
  const answers = []
  const checklist = testId('0312/' + run + '/' + vehicle.placa)
  const previous = result(await admin.from('checklists').select('id,km').eq('id', checklist).maybeSingle(), 'Consultar tentativa')
  for (const item of items) {
    if (selected && !selected.has(item.nome)) continue
    if (informative.has(item.nome)) {
      skipped.push(item.nome)
      continue
    }
    if (driversOnly.has(item.nome) || item.tipo_detalhamento === 'foto_evidencia') {
      skipped.push(item.nome)
      if (driversOnly.has(item.nome)) {
        answers.push({ item_id: item.id, resposta: 'nao_aplica', observacao: 'Fixture Gol sem acessórios de batedor' })
      } else {
        const name = item.id + '.png'
        const path = vehicle.id + '/qa-' + checklist + '/' + name
        if (!previous) await photo(actor.client,'checklist-fotos',path)
        answers.push({ item_id: item.id, resposta: 'ok', fotos: [
          { storage_path: path, nome_original: name, tamanho_bytes: png.length, mime_type: 'image/png' },
        ] })
      }
      continue
    }
    const route = rules.filter(rule => rule.item_id === item.id)
    assert.equal(route.length, 1, 'Rota única para ' + item.nome)
    const sector = expectedSector(profile, item.nome, route[0].modulo.codigo)
    assert.equal(route[0].modulo.codigo, sector)
    const defect = links.find(link => link.item_id === item.id && link.defeito?.ativo)
    assert(defect, 'Defeito cadastrado para ' + item.nome)
    const name = item.id + '.png'
    const path = vehicle.id + '/qa-' + checklist + '/' + name
    if (!previous) await photo(actor.client, 'checklist-fotos', path)
    answers.push({
      item_id: item.id, resposta: 'nao_ok', observacao: 'SIMULAÇÃO DE REUNIÃO: ' + item.nome,
      defeito_ids: [defect.defeito_id],
      pneus: item.tipo_detalhamento === 'pneu' ? [
        { lado:'E', eixo:1, posicao:'externo', ordem:1, defeito_id:defect.defeito_id },
      ] : [],
      fotos: [{ storage_path: path, nome_original: name, tamanho_bytes: png.length, mime_type: 'image/png' }],
    })
    expected.push({ item: item.id, nome: item.nome, defect: defect.defeito_id, sector, path })
  }

  const context = result(await admin.from('checklist_contextos').select('id').eq('codigo', contexts[profile]).single(), 'Contexto rotina')
  if (!previous) {
    const payload = {
      checklist: { id: checklist, veiculo_id: vehicle.id, motorista_id:'f4100000-0000-4000-8000-000000000100',
        checklist_perfil_id: vehicle.checklist_perfil_id, template_version_id: model, contexto_id: context.id,
        tipo: 'operacional', km: profile === 'carreta_p4' ? null : (vehicle.km_atual ?? 20000) + 1,
        observacoes_gerais: 'SIMULAÇÃO EM BANCO ISOLADO · reunião 03/12' },
      respostas: answers,
      caminhos_fotos: answers.flatMap(answer => (answer.fotos ?? []).map(file => file.storage_path)),
    }
    const request = { p_ator: actor.user, p_hash: createHash('sha256').update(JSON.stringify(payload)).digest('hex'), p_dados: payload }
    result(await admin.rpc('persistir_finalizacao_checklist', request), 'Finalizar ' + vehicle.placa)
    const replay = result(await admin.rpc('persistir_finalizacao_checklist', request), 'Reenviar ' + vehicle.placa)
    assert.equal(replay.idempotentReplay, true)
  }
  const orders = result(await admin.from('ordens_trabalho')
    .select('id,numero,veiculo_id,item_id,status,modulo:modulos(codigo),detalhes:ordem_servico_itens(defeito_id,metadata)')
    .eq('checklist_id', checklist).order('numero'), 'OS de ' + vehicle.placa)
  assert.equal(orders.length, expected.length)
  const photos = result(await admin.from('checklist_fotos').select('storage_path').eq('checklist_id', checklist), 'Fotos do checklist')
  assert.equal(photos.length, answers.flatMap(answer => answer.fotos ?? []).length)
  assert.equal(new Set(photos.map(file => file.storage_path)).size, photos.length)
  for (const expectation of expected) {
    const [order, ...duplicates] = orders.filter(order => order.item_id === expectation.item)
    assert(order && duplicates.length === 0, 'OS distinta em ' + expectation.nome)
    assert.equal(order.veiculo_id, vehicle.id)
    assert.equal(order.modulo.codigo, expectation.sector)
    assert.deepEqual(order.detalhes.map(part => part.defeito_id), [expectation.defect])
    assert.deepEqual(order.detalhes[0].metadata.fotos.map(image => image.storage_path), [expectation.path])
  }
  return { plate:vehicle.placa, checklist, orders, expected, skipped, photos:photos.length }
}

async function complete(order, session) {
  if (order.status === 'concluida') return
  const { client, user } = session
  const path = user + '/' + order.id + '/evidencia-0312.png'
  const send = (status, evidence = null) => client.rpc('registrar_tratativa_os', {
    p_ordem_id:order.id, p_status:status, p_tratativa:'SIMULAÇÃO · reunião · ' + status,
    p_solucao:status === 'resolvida' ? 'Serviço de demonstração concluído' : null, p_evidencia_path:evidence,
  })
  if (order.status === 'aberta') result(await send('em_execucao'), 'Iniciar OS ' + order.numero)
  if (order.status !== 'aguardando_validacao') {
    assert.equal((await send('resolvida')).error?.code, '23514')
    await photo(client, 'os-evidencias', path)
    result(await send('resolvida',path), 'Resolver OS ' + order.numero)
  }
  result(await send('concluida'), 'Concluir OS ' + order.numero)
  order.status = 'concluida'
}

async function audit(order, session) {
  const { client, user } = session
  const historical = result(await client.from('ordem_trabalho_historico').select('status_novo,usuario_id,criado_em,metadata')
    .eq('ordem_id',order.id).filter('metadata->>tipo','eq','tratativa'), 'Histórico setorial')
  const timeline = result(await client.from('eventos_vida').select('usuario_id,data_evento,metadata,anexos:eventos_vida_anexos(storage_path)')
    .eq('origem_id',order.id).eq('tipo_evento','ordem_servico_tratativa'), 'Linha de Vida')
  assert.equal(historical.length, 3)
  assert.equal(timeline.length, 3)
  for (const stage of ['em_execucao','resolvida','concluida']) {
    const event = timeline.filter(event => event.metadata.status_novo === stage)
    const record = historical.filter(record => record.status_novo === stage)
    assert.equal(record.length, 1)
    assert.equal(event.length, 1)
    assert.equal(record[0].usuario_id,user)
    assert.equal(event[0].usuario_id,user)
    assert.equal(event[0].data_evento,record[0].criado_em)
    if (stage === 'resolvida') {
      assert.equal(event[0].anexos.length,1)
      const path = event[0].anexos[0].storage_path
      assert.equal(path,record[0].metadata.evidencia_path)
      const proof = result(await client.storage.from('os-evidencias').download(path), 'Evidência da Linha de Vida')
      assert(Buffer.from(await proof.arrayBuffer()).equals(png))
    }
  }
}

async function main() {
  const users = await fictitiousUsers()
  const run = process.argv[2]
  if (run === 'conta') {
    assert(password)
    if (!users.some(user => user.email === 'qa-demo-leves@example.invalid')) {
      result(await admin.auth.admin.createUser({ email:'qa-demo-leves@example.invalid', password, email_confirm:true }), 'Criar conta fictícia')
    }
    return
  }
  assert(['matriz','impressao','demonstracao'].includes(run))
  const actor = await login('qa-fluxo-coordenador')
  const demoTargets = ['BRQ-2C51','LMT-2I16']
  const specific = process.argv[3]
  if (specific) assert(run==='demonstracao' && demoTargets.includes(specific))
  const targets = run === 'impressao' ? ['BRQ-2C51']
    : run === 'demonstracao' ? (specific ? [specific] : demoTargets) : vehiclePlates
  const vehicles = result(await admin.from('veiculos').select('id,placa,km_atual,checklist_perfil_id,perfil:checklist_perfis(codigo,template:checklist_templates(versao_atual_id))')
    .in('placa',targets).order('placa'), 'Veículos da reunião')
  assert.equal(vehicles.length,targets.length)
  const output = []
  for (const vehicle of vehicles) output.push(await operation(vehicle,run,actor))
  if (run === 'matriz') {
    const all = output.flatMap(entry => entry.orders)
    const sessions = {}
    for (const [sector, account] of Object.entries(team)) {
      const session = await login(account)
      const ids = all.map(order => order.id)
      const rows = result(await session.client.from('ordens_trabalho').select('id').in('id',ids), 'Fila autenticada de ' + sector)
      const own = all.filter(order => order.modulo.codigo === sector).map(order => order.id)
      assert.deepEqual(rows.map(row => row.id).sort(), own.sort())
      const events = result(await session.client.from('eventos_vida').select('origem_id').eq('origem_tipo','ordem_servico').in('origem_id',ids), 'Visibilidade na Linha de Vida')
      assert(events.every(event => own.includes(event.origem_id)))
      sessions[sector] = session
    }
    for (const order of all) {
      const session = sessions[order.modulo.codigo]
      await complete(order,session)
      await audit(order,session)
    }
  }
  for (const entry of output) {
    const totals = {}
    for (const expected of entry.expected) {
      const order = entry.orders.find(order => order.item_id === expected.item)
      const counts = totals[expected.sector] ??= [0,0,0]
      counts[0]++
      counts[1]++
      if (order.status === 'concluida') counts[2]++
    }
    console.log(JSON.stringify({ placa:entry.plate, checklist:entry.checklist, fotos:entry.photos,
      setores:totals, itens:entry.expected.map(data => [data.nome,data.sector,entry.orders.find(order => order.item_id === data.item).numero]),
      foraDoRoteamento:entry.skipped }))
  }
}

main().catch(error => { console.error(error.message); process.exitCode=1 })
