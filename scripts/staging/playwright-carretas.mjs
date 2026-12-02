import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const playwright = await import(process.env.QA_PW_CORE
  ? pathToFileURL(resolve(process.env.QA_PW_CORE, 'index.js')).href
  : 'playwright')
const { chromium } = playwright.default ?? playwright

const app = process.env.QA_APP_ORIGIN || 'http://127.0.0.1:4328'
assert(['http://127.0.0.1:4328','http://127.0.0.1:4329'].includes(app))
const api = 'http://127.0.0.1:56321'
const plate = process.env.QA_CARRETAS_PLATE || 'QA26P04'
const password = process.env.QA_CARRETAS_PASSWORD
const checklistId = process.env.QA_CARRETAS_CHECKLIST_ID
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMBApWemVwAAAAASUVORK5CYII=', 'base64')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }

async function login(browser, role, mobile = false) {
  const context = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 880 } })
  await context.addInitScript(() => { window.print = () => {} })
  const page = await context.newPage()
  page.setDefaultTimeout(18000)
  assert((await page.goto(app + '/login', { waitUntil: 'domcontentloaded' })).ok())
  const show = page.getByRole('button', { name: 'Mostrar senha', exact: true })
  const hide = page.getByRole('button', { name: 'Ocultar senha', exact: true })
  for (let retry = 0; ; retry++) {
    await show.click()
    try {
      await hide.waitFor({ timeout: 1500 })
      break
    } catch (error) {
      if (retry === 8) throw error
    }
  }
  await hide.click()
  await page.locator('input[type=email]').fill(`qa-carretas-${role}@example.invalid`)
  await page.locator('input[type=password]').fill(password)
  const [auth] = await Promise.all([
    page.waitForResponse(res => res.url().startsWith(api + '/auth/v1/token')),
    page.locator('button[type=submit]').click(),
  ])
  assert(auth.ok())
  await page.waitForFunction(() => document.cookie.split(';').some(cookie => /^\s*sb-.*auth-token/.test(cookie)))
  const response = await page.goto(app + '/manutencao-carretas/os', { waitUntil: 'domcontentloaded' })
  assert(response.ok())
  await page.getByRole('region', { name: plate }).waitFor()
  return page
}

async function snapshot(db) {
  const { data: vehicle, error } = await db.from('veiculos').select('id').eq('placa', plate).single()
  assert.ifError(error)
  const { data: orders, error: ordersError } = await db.from('ordens_trabalho')
    .select('id,numero,status,prioridade,titulo,atualizado_em,item_id,item:checklist_items(nome)')
    .eq('veiculo_id', vehicle.id).eq('checklist_id', checklistId).order('numero')
  assert.ifError(ordersError)
  const { data: history, error: historyError } = await db.from('ordem_trabalho_historico')
    .select('id,ordem_id,usuario_id,criado_em,metadata').in('ordem_id', orders.map(order => order.id)).order('id')
  assert.ifError(historyError)
  const { data: timeline, error: timelineError } = await db.from('eventos_vida')
    .select('id,origem_id,usuario_id,data_evento,metadata').eq('veiculo_id', vehicle.id)
    .in('origem_id', orders.map(order => order.id)).order('id')
  assert.ifError(timelineError)
  return { orders, history, timeline }
}

async function print(page, button, orders) {
  const [popup] = await Promise.all([page.waitForEvent('popup'), button.click()])
  const rows = popup.locator('tbody tr')
  await rows.first().waitFor()
  const printed = await rows.locator('td:first-child').allTextContents()
  assert.deepEqual(printed, orders.map(order => '#' + order.numero))
  const problems = await rows.locator('td:nth-child(2)').allTextContents()
  const priorities = await rows.locator('td:nth-child(3)').allTextContents()
  orders.forEach((order, index) => {
    assert(problems[index].includes(order.item.nome), 'O papel deve identificar o defeito, mesmo se o título da OS for genérico')
    assert.equal(priorities[index], { critica:'Crítica', media:'Média', baixa:'Baixa' }[order.prioridade])
  })
  assert.equal(await popup.locator('thead').getByText(plate, { exact: false }).count(), 1)
  assert.equal(await popup.locator('thead').evaluate(node => getComputedStyle(node).display), 'table-header-group')
  const pdf = await popup.pdf({ preferCSSPageSize: true })
  assert.match(pdf.toString('latin1'), /\/Count 1\b/)
  return popup
}

async function treat(page, order) {
  await page.getByRole('link', { name: 'OS #' + order.numero, exact: true }).click()
  const status = page.locator('#status-os')
  await status.waitFor()
  const action = page.getByRole('button', { name: 'Registrar tratativa', exact: true })
  for (const stage of ['em_execucao', 'resolvida', 'concluida']) {
    await status.selectOption(stage)
    await page.locator('#tratativa-os').fill('QA Carretas ' + stage)
    if (stage === 'resolvida') {
      await page.locator('#solucao-os').fill('Reparo fictício confirmado')
      assert(await action.isDisabled(), 'Resolução precisa exigir evidência')
      await page.locator('#evidencia-os').setInputFiles({ name: 'qa-carretas.png', mimeType: 'image/png', buffer: png })
    }
    await action.click()
    await page.getByText('QA Carretas ' + stage, { exact: true }).waitFor()
  }
  await page.goto(app + '/manutencao-carretas/os', { waitUntil: 'domcontentloaded' })
}

async function main() {
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, api)
  assert.equal(process.env.EMAIL_PROVIDER, 'sandbox')
  assert(password && checklistId)
  const db = createClient(api, process.env.SUPABASE_SERVICE_ROLE_KEY, options)
  const browser = await chromium.launch({ headless: true, channel: 'msedge' })
  try {
    const manager = await login(browser, 'gestor')
    const start = await snapshot(db)
    assert.equal(start.orders.length, 3)
    assert.equal(new Set(start.orders.map(order => order.item_id)).size, 3)
    const scope = manager.getByRole('region', { name: plate })
    const [first, , third] = start.orders

    async function prioritize(order, priority) {
      await scope.getByLabel('Prioridade da OS #' + order.numero).selectOption(priority)
      await manager.waitForFunction(({ number, priority }) => {
        const control = document.querySelector(`select[aria-label="Prioridade da OS #${number}"]`)
        return control && !control.disabled && control.value === priority
      }, { number: order.numero, priority })
    }
    await prioritize(first, 'baixa')
    await prioritize(third, 'critica')
    const beforePrint = await snapshot(db)
    assert.deepEqual(beforePrint.orders.map(order => order.prioridade), ['baixa', 'media', 'critica'])
    const [low, medium, critical] = beforePrint.orders
    assert.equal(beforePrint.history.length - start.history.length, 2)
    assert.equal(beforePrint.timeline.length - start.timeline.length, 2)

    await scope.getByLabel('Selecionar OS #' + first.numero).check()
    await scope.getByLabel('Selecionar OS #' + third.numero).check()
    const grouped = manager.getByRole('button', { name: 'Imprimir seleção por placa' })
    await (await print(manager, grouped, [critical, low])).close()
    await scope.getByLabel('Selecionar todas as OS de ' + plate).check()
    const document = await print(manager, grouped, [critical, medium, low])
    await document.evaluate(() => {
      const body = window.document.querySelector('tbody')
      for (let index = 0; index < 63; index++) body.append(body.rows[0].cloneNode(true))
    })
    const multipage = await document.pdf({ preferCSSPageSize: true })
    assert.match(multipage.toString('latin1'), /\/Count [2-9]\b/)
    assert.equal(await document.locator('tbody tr').count(), 66)
    await document.close()
    const individual = scope.locator('li').filter({ has: manager.getByRole('link', { name: 'OS #' + medium.numero, exact: true }) })
      .getByRole('button', { name: 'Imprimir OS individual' })
    await (await print(manager, individual, [medium])).close()
    assert.deepEqual(await snapshot(db), beforePrint, 'Impressão deve preservar fila e históricos')
    console.log(`Impressão ${plate}: duas [${critical.numero}, ${low.numero}], três [${critical.numero}, ${medium.numero}, ${low.numero}], individual [${medium.numero}], nomes dos defeitos, prioridades e PDF com 66 linhas em múltiplas páginas`)

    const office = await login(browser, 'oficina', true)
    const workshop = office.getByRole('region', { name: plate })
    assert.deepEqual(await workshop.getByRole('link').allTextContents(), [critical, medium, low].map(order => 'OS #' + order.numero))
    assert.equal(await workshop.getByRole('button', { name: /Imprimir/ }).count(), 0)
    console.log('Oficina em emulação mobile: três OS independentes na mesma ordem')
    const actor = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, options)
    assert.ifError((await actor.auth.signInWithPassword({ email: 'qa-carretas-oficina@example.invalid', password })).error)
    assert.equal((await actor.rpc('priorizar_os_carretas', { p_ordem_id: first.id, p_prioridade: 'alta' })).error?.code, '42501')
    assert.equal((await actor.from('ordens_trabalho').update({ prioridade: 'alta' }).eq('id', first.id)).error?.code, '42501')
    const planner = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, options)
    assert.ifError((await planner.auth.signInWithPassword({ email: 'qa-carretas-gestor@example.invalid', password })).error)
    assert.equal((await planner.rpc('registrar_tratativa_os', {
      p_ordem_id: first.id, p_status: 'em_execucao', p_tratativa: 'QA autorização',
      p_solucao: null, p_evidencia_path: null,
    })).error?.code, '42501')

    for (const order of [critical, medium, low]) await treat(office, order)
    const end = await snapshot(db)
    assert(end.orders.every(order => order.status === 'concluida'))
    assert.equal(end.history.length - beforePrint.history.length, 9)
    assert.equal(end.timeline.length - beforePrint.timeline.length, 9)
    console.log('Oficina: 3 OS concluídas pela interface com evidência obrigatória e 9 tratativas em cada histórico')
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
