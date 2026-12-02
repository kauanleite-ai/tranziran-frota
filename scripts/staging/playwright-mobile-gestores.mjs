import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const api = 'http://127.0.0.1:56321'
const app = 'http://127.0.0.1:4330'
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, api, 'Use o Supabase Docker descartável')
assert.equal(process.env.EMAIL_PROVIDER, 'sandbox')
const { chromium, devices } = await import(process.env.QA_PW_CORE
  ? pathToFileURL(resolve(process.env.QA_PW_CORE, 'index.mjs')).href : 'playwright')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(api, process.env.SUPABASE_SERVICE_ROLE_KEY, options)
const nonce = randomBytes(4).toString('hex')
const password = 'Qa9!' + randomUUID()
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMBApWemVwAAAAASUVORK5CYII=', 'base64')
const outros = {
  manutencao: 'manutencao_cavalos', leves: 'manutencao_leves', borracharia: 'borracharia',
  frota: 'frota', lavagem: 'lavagem', rastreamento: 'rastreamento', abastecimento: 'abastecimento',
}

async function dado(promise) {
  const { data, error } = await promise
  if (error) throw new Error(`QA local: ${error.code ?? error.status} ${error.message}`)
  return data
}

async function criarConta(nome, perfil, legado, codigos, aprova, edita, frota, modulos, checklistProfiles = []) {
  const email = `qa-mobile-${nome}-${nonce}@example.invalid`
  const { user } = await dado(admin.auth.admin.createUser({ email, password, email_confirm: true }))
  await dado(admin.from('usuarios_perfis').upsert({
    user_id: user.id, email, perfil, nome: `QA ${nome}`, ativo: true, somente_mobile: legado,
    empresa_id: frota.empresa_id, unidade_id: frota.unidade_id,
  }, { onConflict: 'user_id' }))
  const modulosConta = codigos.map(codigo => modulos.get(codigo))
  const setores = [...new Set(modulosConta.map(modulo => modulo.setor_id).filter(Boolean))]
  await dado(admin.from('usuario_setores').upsert(setores.map((setor_id, i) => ({
    user_id: user.id, setor_id, ativo: true, principal: i === 0,
  })), { onConflict: 'user_id,setor_id' }))
  await dado(admin.from('usuario_modulos').upsert(modulosConta.map(modulo => ({
    user_id: user.id, modulo_id: modulo.id, ativo: true, pode_visualizar: true,
    pode_editar: edita && modulo.codigo !== 'checklist', pode_aprovar: aprova,
    pode_criar: modulo.codigo === 'checklist',
  })), { onConflict: 'user_id,modulo_id' }))
  if (checklistProfiles.length) await dado(admin.from('usuario_checklist_perfis').insert(checklistProfiles.map(checklist_perfil_id => ({
    user_id: user.id, checklist_perfil_id, ativo: true,
  }))))
  return { id: user.id, email }
}

async function abrir(browser, conta, mobile, esperado, entrada = '/login') {
  const ctx = await browser.newContext(mobile
    ? devices['iPhone 13']
    : { viewport: { width: 1280, height: 880 } })
  await ctx.addInitScript(() => { window.print = () => {} })
  const page = await ctx.newPage()
  page.setDefaultTimeout(22000)
  assert((await page.goto(app + entrada, { waitUntil: 'domcontentloaded' })).ok())
  const show = page.getByRole('button', { name: 'Mostrar senha', exact: true })
  const hide = page.getByRole('button', { name: 'Ocultar senha', exact: true })
  for (let tentativa = 0; ; tentativa++) {
    await show.click()
    try { await hide.waitFor({ timeout: 1200 }); break }
    catch (error) { if (tentativa > 6) throw error }
  }
  await hide.click()
  await page.locator('input[type=email]').fill(conta.email)
  await page.locator('input[type=password]').fill(password)
  const response = page.waitForResponse(r => r.url().startsWith(api + '/auth/v1/token'))
  await page.locator('button[type=submit]').click()
  assert((await response).ok())
  await page.waitForURL(app + esperado, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle')
  return page
}

async function listaNegada(page, destino) {
  const response = await page.goto(app + destino, { waitUntil: 'domcontentloaded' })
  if (response.status() === 200) {
    // Next.js pode começar a resposta antes de resolver o segmento dinâmico.
    await page.getByRole('heading', { name: '404', exact: true }).waitFor()
  } else {
    assert([403, 404].includes(response.status()), `URL sem autorização ${destino}: ${response.status()}`)
  }
  assert.equal(await page.getByText('Histórico da OS', { exact: true }).count(), 0)
}

async function esperarStatus(page, texto) {
  await page.getByText(texto, { exact: false }).first().waitFor()
}

async function conferirTratativa(page, ordem, oficina) {
  await page.locator(`a[href="/mobile/carretas/os/${ordem.id}"]`).click()
  const nota = page.getByLabel('Tratativa realizada')
  await nota.fill('Início confirmado após girar')
  await page.setViewportSize({ width: 844, height: 390 })
  assert.equal(await nota.inputValue(), 'Início confirmado após girar')
  assert.equal(new URL(page.url()).pathname, `/mobile/carretas/os/${ordem.id}`)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Iniciar serviço', exact: true }).click()
  const resolver = page.getByRole('button', { name: 'Resolver com evidência' })
  await resolver.waitFor()
  await nota.fill('Reparo feito com foto')
  await page.getByLabel('Solução', { exact: true }).fill('Peça trocada e testada')
  const camera = page.getByLabel('Fotografar evidência')
  assert.equal(await camera.getAttribute('capture'), 'environment')
  assert(await resolver.isDisabled())
  await camera.setInputFiles({ name: 'foto-qa.png', mimeType: 'image/png', buffer: png })
  assert(await resolver.isEnabled())

  const caminho = url => url.origin === app && url.pathname === `/mobile/carretas/os/${ordem.id}`
  let respostaPerdida = false
  const perderResposta = async rota => {
    if (respostaPerdida || rota.request().method() !== 'POST' || !rota.request().headers()['next-action']) return rota.continue()
    const resposta = await rota.fetch()
    assert.equal(resposta.status(), 200)
    respostaPerdida = true
    await rota.abort('connectionreset')
  }
  await page.route(caminho, perderResposta)
  await resolver.click()
  await page.getByRole('alert').filter({ hasText: /failed|fetch|confirmar|tratativa/i }).waitFor()
  assert(respostaPerdida)
  await page.unroute(caminho, perderResposta)
  await resolver.click()
  await page.getByRole('button', { name: 'Concluir OS' }).waitFor()
  const evidence = await page.getByRole('link', { name: 'Abrir evidência da resolução' }).getAttribute('href')
  const arquivo = await page.request.get(evidence)
  assert(arquivo.ok() && (await arquivo.body()).equals(png))
  await nota.fill('Baixa após revisão')
  await page.getByRole('button', { name: 'Concluir OS' }).click()
  await page.getByRole('button', { name: 'Concluir OS' }).waitFor({ state: 'detached' })
  await esperarStatus(page, 'Concluída')
  assert.equal(await page.getByText('Reparo feito com foto', { exact: true }).count(), 1)
  assert(await page.getByText('QA oficina', { exact: false }).count() >= 3)

  const historico = await dado(admin.from('ordem_trabalho_historico').select('status_novo,usuario_id,criado_em')
    .eq('ordem_id', ordem.id).eq('usuario_id', oficina.id))
  const eventos = await dado(admin.from('eventos_vida').select('usuario_id,data_evento,metadata')
    .eq('origem_id', ordem.id).eq('tipo_evento', 'ordem_servico_tratativa'))
  assert.deepEqual(historico.map(e => e.status_novo).sort(), ['concluida', 'em_execucao', 'resolvida'])
  assert.equal(eventos.length, 3)
  for (const h of historico) {
    assert(eventos.some(e => e.metadata.status_novo === h.status_novo && e.usuario_id === h.usuario_id && e.data_evento === h.criado_em))
  }
  const upload = await dado(admin.storage.from('os-evidencias').list(`${oficina.id}/${ordem.id}`))
  assert.equal(upload.length, 1)
}

async function preencherChecklist(page, placa, km, perfil, rotulo, mobile, foraDoEscopo) {
  const rota = mobile ? '/mobile/checklists/novo?perfil=' + perfil : '/checklists/novo'
  assert((await page.goto(app + rota, { waitUntil: 'networkidle' })).ok())
  const busca = page.getByPlaceholder(mobile ? 'Placa ou frota' : 'Buscar por placa ou código...')
  await busca.fill(foraDoEscopo)
  assert.equal(await page.getByText(foraDoEscopo, { exact: true }).count(), 0)
  await busca.fill(placa)
  await page.getByText(placa, { exact: true }).first().click()
  const motorista = page.locator('option').filter({ hasText: /Motorista de Homologacao/ }).first()
  if (await motorista.count()) await motorista.locator('..').selectOption(await motorista.getAttribute('value'))
  else await page.getByText('Motorista de Homologacao', { exact: true }).click()
  if (mobile) {
    const tipo = page.locator('select').filter({ has: page.locator('option[value=operacional]') })
    if (await tipo.count()) await tipo.selectOption('operacional')
    const contexto = page.locator('label').filter({ hasText: /Contexto/ }).locator('select')
    await contexto.waitFor()
    const value = await contexto.locator('option').first().getAttribute('value')
    if (value) await contexto.selectOption(value)
  }
  await page.getByPlaceholder(mobile ? 'Ex.: 152340' : 'Ex: 152340').fill(String(km))
  const justificativa = page.getByPlaceholder(/KM lido no painel/)
  if (await justificativa.count()) await justificativa.fill(rotulo)
  await page.getByRole('button', {
    name: mobile ? 'Começar preenchimento' : 'Continuar para o checklist', exact: true,
  }).click()
  const finalizar = page.getByRole('button', { name: mobile ? 'Finalizar e enviar' : 'Finalizar checklist', exact: true })
  const proxima = page.getByRole('button', { name: mobile ? 'Próxima etapa' : 'Próxima categoria', exact: true })
  await finalizar.or(proxima).first().waitFor()
  let marcouDefeito = false
  for (let i = 0; i < 10; i++) {
    const conformes = page.getByRole('button', { name: mobile ? 'OK nos simples' : 'Conforme', exact: true })
    for (const button of await conformes.all()) if (await button.isVisible()) await button.click()
    if (mobile) {
      for (const button of await page.getByRole('button', { name: 'OK', exact: true }).all()) {
        if (await button.isVisible()) await button.click()
      }
      for (const item of ['Cama (Carro Batedor)', 'Cones (Batedor)', 'Bandeirolas (Batedor)']) {
        const title = page.getByText(item, { exact: true })
        if (!await title.count()) continue
        await title.click()
        await title.locator('xpath=ancestor::*[.//button[normalize-space()="Avaria"]][1]')
          .getByRole('button', { name: 'N/A', exact: true }).click()
      }
    }
    const titulo = page.getByText('Pneus em uso', { exact: true })
    if (!marcouDefeito && await titulo.count()) {
      if (mobile) await titulo.click()
      const nome = mobile ? 'Avaria' : 'Não conforme'
      const controle = titulo.locator('xpath=ancestor::*[.//button[normalize-space()="' + nome + '"]][1]')
      const card = mobile ? controle : controle.locator('xpath=..')
      await card.getByRole('button', { name: nome, exact: true }).click()
      await card.getByRole('checkbox', { name: 'Pneu em uso furado ou perdendo pressão', exact: false }).check()
      await card.locator('textarea').fill('Avaria de teste, posição dianteira esquerda')
      if (mobile) await card.getByText('Adicionar', { exact: true }).click()
      const upload = mobile ? null : page.waitForResponse(res =>
        res.url().includes('/storage/v1/object/checklist-fotos/') && res.request().method() === 'POST')
      await card.locator('input[type=file]').setInputFiles({ name: 'origem-qa.png', mimeType: 'image/png', buffer: png })
      if (mobile) await card.getByText('1 foto adicionada', { exact: true }).waitFor()
      else assert((await upload).ok())
      marcouDefeito = true
    }
    if (mobile) {
      const slots = page.getByText('Evidência fotográfica', { exact: true })
      for (let count = await slots.count(); count > 0; count--) {
        const card = slots.first().locator('xpath=../../../..')
        await card.getByRole('button', { name: 'Adicionar', exact: true }).click()
        await card.locator('input[type=file]').setInputFiles({ name: 'conforme-qa.png', mimeType: 'image/png', buffer: png })
        await slots.nth(count - 1).waitFor({ state: 'detached' })
      }
    }
    const semAvaria = page.getByText('SEM AVARIAS VISUAIS', { exact: true })
    if (await semAvaria.count()) await semAvaria.click()
    if (await finalizar.isVisible()) break
    const etapa = mobile ? await page.getByText(/ETAPA \d+ DE \d+/i).first().innerText() : null
    await proxima.click()
    if (etapa) await page.getByText(etapa, { exact: true }).waitFor({ state: 'hidden' })
  }
  assert(marcouDefeito)
  const observacoes = mobile
    ? page.getByText('Observações gerais', { exact: true }).locator('xpath=..').locator('textarea')
    : page.getByPlaceholder('Alguma observação adicional sobre o veículo ou o checklist?')
  await observacoes.fill(rotulo)
  if (mobile) {
    await page.setViewportSize({ width: 844, height: 390 })
    assert.equal(await observacoes.inputValue(), rotulo)
    await page.setViewportSize({ width: 390, height: 844 })
  }
  await finalizar.click()
  await page.waitForURL(mobile ? /\/finalizado\/[\da-f-]+$/ : /\/checklists\/[\da-f-]+$/, { timeout: 30000 })
  const id = new URL(page.url()).pathname.split('/').at(-1)
  const checklist = await dado(admin.from('checklists').select('observacoes_gerais,status').eq('id', id).single())
  assert.equal(checklist.status, 'concluido')
  assert(checklist.observacoes_gerais?.startsWith(rotulo))
  return dado(admin.from('ordens_trabalho').select('id,numero').eq('checklist_id', id).single())
}

async function main() {
  const { users } = await dado(admin.auth.admin.listUsers({ page: 1, perPage: 1000 }))
  assert(users.every(user => user.email?.endsWith('@example.invalid')), 'A base contém contas fora da homologação')
  const catalogo = await dado(admin.from('modulos').select('id,codigo,setor_id,nome,rota_mobile,possui_mobile'))
  const modulos = new Map(catalogo.map(modulo => [modulo.codigo, modulo]))
  for (const [slug, codigo] of Object.entries({ carretas: 'manutencao_carretas', ...outros })) {
    assert.equal(modulos.get(codigo).rota_mobile, '/mobile/' + slug)
    assert.equal(modulos.get(codigo).possui_mobile, true)
  }
  const perfis = await dado(admin.from('checklist_perfis').select('id,codigo').in('codigo', [
    'carreta_p4', 'veiculo_leve_gol', 'veiculo_leve_fiorino',
  ]))
  const clone = async (codigo, indice) => {
    const checklist_perfil_id = perfis.find(p => p.codigo === codigo).id
    const [fonte] = await dado(admin.from('veiculos').select('empresa_id,unidade_id,tipo')
      .eq('checklist_perfil_id', checklist_perfil_id).limit(1))
    const placa = 'QAV' + indice + nonce.slice(0, 3).toUpperCase()
    return dado(admin.from('veiculos').insert({
      ...fonte, placa, codigo_frota: placa, status: 'ativo', checklist_perfil_id, checklist_base_concluido: true,
      km_atual: codigo === 'carreta_p4' ? null : 20000,
    }).select().single())
  }
  const carreta = await clone('carreta_p4', 1)
  const gol = await clone('veiculo_leve_gol', 2)
  const fiorino = await clone('veiculo_leve_fiorino', 3)
  const [equipamentos, oficina, outro, coordenador, supervisor] = await Promise.all([
    criarConta('equipamentos', 'gestor', false, ['manutencao_carretas'], true, false, carreta, modulos),
    criarConta('oficina', 'gestor', false, ['manutencao_carretas', 'registro_vida'], false, true, carreta, modulos),
    criarConta('multissetor', 'gestor', false, Object.values(outros), false, true, carreta, modulos),
    criarConta('coordenador', 'coordenador', true, ['checklist', 'borracharia'], true, true, gol, modulos,
      [gol.checklist_perfil_id, fiorino.checklist_perfil_id]),
    criarConta('supervisor', 'supervisor', false, ['checklist', 'borracharia'], true, true, fiorino, modulos,
      [fiorino.checklist_perfil_id]),
  ])
  const abrirOrdem = async (codigo, titulo) => {
    const modulo = modulos.get(codigo)
    return dado(admin.from('ordens_trabalho').insert({
      veiculo_id: carreta.id, modulo_id: modulo.id, setor_id: modulo.setor_id,
      titulo, descricao: titulo, aberta_por: equipamentos.id,
    }).select('id,numero').single())
  }
  const ordens = []
  for (const nome of ['Assoalho', 'Lonas de freio', 'Mangueiras']) ordens.push(await abrirOrdem('manutencao_carretas', nome))
  const amostras = {}
  for (const [slug, codigo] of Object.entries(outros)) amostras[slug] = await abrirOrdem(codigo, `Falha em ${slug}`)

  const browser = await chromium.launch({ headless: true, channel: 'msedge' })
  try {
    const desktop = await abrir(browser, equipamentos, false, '/manutencao-carretas/os')
    const filaWeb = desktop.getByRole('region', { name: carreta.placa })
    for (const [ordem, prioridade] of [[ordens[0], 'baixa'], [ordens[2], 'critica']]) {
      const select = filaWeb.getByLabel(`Prioridade da OS #${ordem.numero}`)
      const alteracao = desktop.waitForResponse(r =>
        r.request().method() === 'POST' && r.url() === app + '/manutencao-carretas/os')
      await select.selectOption(prioridade)
      assert((await alteracao).ok())
      assert.equal((await dado(admin.from('ordens_trabalho').select('prioridade').eq('id', ordem.id).single())).prioridade, prioridade)
    }
    await filaWeb.getByLabel(`Selecionar OS #${ordens[0].numero}`).check()
    await filaWeb.getByLabel(`Selecionar OS #${ordens[2].numero}`).check()
    const popup = desktop.waitForEvent('popup')
    await desktop.getByRole('button', { name: 'Imprimir seleção por placa' }).click()
    const papel = await popup
    await papel.locator('tbody tr').first().waitFor()
    assert.deepEqual(await papel.locator('tbody td:first-child').allTextContents(), [`#${ordens[2].numero}`, `#${ordens[0].numero}`])
    await papel.close()

    const [mobile, equipamentosMobile, oficinaWeb] = await Promise.all([
      abrir(browser, oficina, true, '/mobile/carretas'),
      abrir(browser, equipamentos, true, '/mobile/carretas'),
      abrir(browser, oficina, false, '/manutencao-carretas/os'),
    ])
    await equipamentosMobile.getByRole('region', { name: carreta.placa })
      .getByLabel(`Prioridade da OS #${ordens[2].numero}`).waitFor()
    assert(await equipamentosMobile.getByRole('button', { name: 'Imprimir seleção por placa' }).isVisible())
    assert.equal(await oficinaWeb.getByRole('button', { name: /Imprimir/ }).count(), 0)
    const filaMobile = mobile.getByRole('region', { name: carreta.placa })
    assert.deepEqual(await filaMobile.getByRole('link').allTextContents(),
      [ordens[2], ordens[1], ordens[0]].map(ordem => `OS #${ordem.numero}`))
    assert.equal(await mobile.getByRole('button', { name: /Imprimir/ }).count(), 0)
    await mobile.getByLabel('Buscar por placa').fill(carreta.placa.toLowerCase())
    assert.equal(await mobile.getByRole('region').count(), 1)
    await conferirTratativa(mobile, ordens[2], oficina)
    const encerrada = await dado(admin.from('ordens_trabalho').select('status').eq('id', ordens[2].id).single())
    assert.equal(encerrada.status, 'concluida')
    await desktop.goto(app + '/manutencao-carretas/os', { waitUntil: 'networkidle' })
    await filaWeb.getByRole('link').first().waitFor()
    await filaWeb.locator(`a[href="/os/${ordens[2].id}"]`).waitFor({ state: 'detached' })
    assert.equal(await filaWeb.getByRole('link').count(), 2)
    await mobile.goto(app + '/registro-vida?placa=' + carreta.placa, { waitUntil: 'domcontentloaded' })
    await esperarStatus(mobile, 'Reparo feito com foto')
    await mobile.getByRole('link', { name: /Abrir evidência/ }).first().waitFor()
    await mobile.goto(app + '/mobile/carretas', { waitUntil: 'networkidle' })
    await mobile.getByLabel('Status', { exact: true }).selectOption('concluida')
    await mobile.locator(`a[href="/mobile/carretas/os/${ordens[2].id}"]`).waitFor()
    console.log('Carretas: prioridade e impressão web, fila mobile, foto, reenvio, baixa e Linha de Vida')

    const multi = await abrir(browser, outro, true, '/mobile/setores')
    assert.equal(await multi.locator('a[href="/mobile/carretas"]').count(), 0)
    for (const slug of Object.keys(outros)) {
      await multi.locator(`a[href="/mobile/${slug}"]`).click()
      await multi.getByRole('heading', { level: 1, name: modulos.get(outros[slug]).nome }).waitFor()
      await multi.locator(`a[href="/mobile/${slug}/os/${amostras[slug].id}"]`).waitFor()
      await multi.waitForLoadState('networkidle')
      await multi.getByLabel('Buscar por placa').fill('ZZZ0000')
      await esperarStatus(multi, 'Nenhuma OS corresponde aos filtros.')
      await multi.getByRole('link', { name: 'Trocar de setor' }).click()
    }
    await listaNegada(multi, `/mobile/carretas/os/${ordens[0].id}`)
    await listaNegada(multi, `/os/${ordens[0].id}`)
    const linkDireto = await abrir(browser, outro, false, `/mobile/leves/os/${amostras.leves.id}?origem=link`,
      `/mobile/leves/os/${amostras.leves.id}?origem=link`)
    await linkDireto.getByRole('heading', { level: 1, name: `OS #${amostras.leves.numero}` }).waitFor()
    const outroWeb = await abrir(browser, outro, false, '/manutencao/os')
    await outroWeb.getByRole('heading', { level: 1 }).first().waitFor()
    console.log('Outros sete setores: seletor, filas e filtros. URLs diretas autorizadas preservadas e Carretas isolada.')

    const coordMobile = await abrir(browser, coordenador, true, '/mobile/checklists')
    const coordWeb = await abrir(browser, coordenador, false, '/checklists')
    const supMobile = await abrir(browser, supervisor, true, '/mobile/checklists')
    const supWeb = await abrir(browser, supervisor, false, '/checklists')
    const solicitadaCoord = await preencherChecklist(coordMobile, gol.placa, 20001, 'veiculo_leve_gol', 'QA coord ' + nonce, true, carreta.placa)
    const solicitadaSupervisor = await preencherChecklist(supWeb, fiorino.placa, 20001, 'veiculo_leve_fiorino', 'QA supervisor ' + nonce, false, gol.placa)
    for (const [conta, celular, web, propria, alheia, placa] of [
      [coordenador, coordMobile, coordWeb, solicitadaCoord, solicitadaSupervisor, gol.placa],
      [supervisor, supMobile, supWeb, solicitadaSupervisor, solicitadaCoord, fiorino.placa],
    ]) {
      await celular.goto(app + '/mobile/checklists/solicitacoes', { waitUntil: 'networkidle' })
      await celular.getByLabel('Buscar por placa').fill(placa)
      await esperarStatus(celular, 'Borracharia')
      await celular.locator(`a[href="/mobile/checklists/solicitacoes/${propria.id}"]`).click()
      await esperarStatus(celular, 'Histórico da OS')
      assert.equal(await celular.getByLabel('Próxima etapa').count(), 0)
      assert.equal(await celular.getByRole('button', { name: 'Iniciar serviço' }).count(), 0)
      const origem = await celular.getByRole('link', { name: /Abrir foto/ }).first().getAttribute('href')
      assert((await celular.request.get(origem)).ok())
      await listaNegada(celular, `/mobile/checklists/solicitacoes/${alheia.id}`)
      await listaNegada(celular, `/mobile/borracharia/os/${propria.id}`)
      await web.goto(app + '/checklists/solicitacoes', { waitUntil: 'domcontentloaded' })
      await web.locator(`a[href="/os/${propria.id}"]`).click()
      assert.equal(await web.getByRole('button', { name: 'Registrar tratativa' }).count(), 0)
      const db = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, options)
      await dado(db.auth.signInWithPassword({ email: conta.email, password }))
      assert.deepEqual(await dado(db.from('ordens_trabalho').select('id').in('id', [propria.id, alheia.id])), [{ id: propria.id }])
      const args = { p_ordem_id: propria.id, p_status: 'em_execucao', p_tratativa: 'Ação fora do escopo', p_solucao: null }
      for (const variante of [args, { ...args, p_evidencia_path: null, p_operacao_id: randomUUID() }]) {
        assert.equal((await db.rpc('registrar_tratativa_os', variante)).error?.code, '42501')
      }
      assert.equal((await db.rpc('priorizar_os_carretas', { p_ordem_id: propria.id, p_prioridade: 'alta' })).error?.code, '42501')
    }
    console.log('Coordenador e Supervisor: entrada em ambos os dispositivos, checklist concluído, fotos e histórico próprios, ações e URLs alheias negadas.')
  } finally {
    await browser.close()
  }
}

await main()
