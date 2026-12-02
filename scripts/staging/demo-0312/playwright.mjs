import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { admin, api, password, png, result } from './local.mjs'

const playwright = await import(process.env.QA_PW_CORE
  ? pathToFileURL(resolve(process.env.QA_PW_CORE, 'index.js')).href
  : 'playwright')
const { chromium } = playwright.default ?? playwright
const app = 'http://127.0.0.1:4329'
const driver = 'f4100000-0000-4000-8000-000000000100'
const coordinator = 'qa-fluxo-coordenador'

async function login(browser, username, mobile = false) {
  const context = await browser.newContext(mobile
    ? { viewport:{ width:390,height:844 }, isMobile:true, hasTouch:true }
    : { viewport:{ width:1300,height:880 } })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  assert((await page.goto(app + '/login', { waitUntil:'domcontentloaded' })).ok())
  const show = page.getByRole('button',{ name:'Mostrar senha',exact:true })
  const hide = page.getByRole('button',{ name:'Ocultar senha',exact:true })
  for (let attempt=0; ; attempt++) {
    await show.click()
    try {
      await hide.waitFor({ timeout:1500 })
      break
    } catch (error) {
      if (attempt>=8) throw error
    }
  }
  await hide.click()
  await page.locator('input[type=email]').fill(username + '@example.invalid')
  await page.locator('input[type=password]').fill(password)
  const [auth] = await Promise.all([
    page.waitForResponse(response => response.url().startsWith(api + '/auth/v1/token')),
    page.locator('button[type=submit]').click(),
  ])
  assert(auth.ok())
  await page.waitForFunction(() => document.cookie.split(';').some(cookie => /^\s*sb-.*auth-token/.test(cookie)))
  return page
}

async function queueAndTimeline(browser, account, path, sector) {
  const page = await login(browser, account)
  try {
    const { id } = await idsFor('LMT-2I16')
    const orders = result(await admin.from('ordens_trabalho').select('id,numero,modulo:modulos(codigo)')
      .eq('veiculo_id',id).eq('status','concluida').order('numero'), 'OS concluídas do Gol')
    const own = orders.find(order => order.modulo.codigo===sector)
    const other = orders.find(order => order.modulo.codigo!==sector)
    assert(own && other)
    const list = await page.goto(app + path, { waitUntil:'domcontentloaded' })
    assert(list.ok())
    await page.getByText('LMT-2I16',{exact:true}).first().waitFor()
    const ownLink = page.locator(`a[href="/os/${own.id}"]`)
    const otherLink = page.locator(`a[href="/os/${other.id}"]`)
    await ownLink.first().waitFor()
    assert.equal(await otherLink.count(),0)
    const timeline = await page.goto(app + '/registro-vida?placa=LMT-2I16', { waitUntil:'domcontentloaded' })
    assert(timeline.ok())
    await page.getByRole('heading',{name:'Eventos de LMT-2I16',exact:true}).waitFor()
    await ownLink.first().waitFor()
    assert.equal(await otherLink.count(),0)
    const links = page.getByRole('link',{name:/Abrir evidência/})
    await links.first().waitFor()
    const href = await links.first().getAttribute('href')
    const evidence = await page.request.get(href)
    assert(evidence.ok() && (await evidence.body()).equals(png))
    assert((await page.locator('tbody').first().innerText()).includes('Autor:'))
    await page.goto(app + '/os/' + other.id,{waitUntil:'domcontentloaded'})
    assert.equal(await page.getByText('Histórico da OS',{exact:true}).count(),0)
    console.log(account + ': fila, Linha de Vida filtrada, autor e evidência HTTP 200')
  } finally {
    await page.context().close()
  }
}

async function idsFor(plate) {
  return result(await admin.from('veiculos').select('id,km_atual').eq('placa',plate).single(), 'Placa da prova')
}

async function assertAttempt(plate, marker, offline = false) {
  const vehicle = await idsFor(plate)
  const rows = result(await admin.from('checklists').select('id,offline_sync_status,offline_operation_id')
    .eq('veiculo_id',vehicle.id).like('observacoes_gerais',marker + '%'), 'Tentativa do navegador')
  assert.equal(rows.length,1)
  if (offline) assert.equal(rows[0].offline_sync_status,'COMPLETED')
  const orders = result(await admin.from('ordens_trabalho').select('modulo:modulos(codigo),item:checklist_items(nome)')
    .eq('checklist_id',rows[0].id), 'OS da tentativa')
  assert.deepEqual(orders.map(row => [row.item.nome,row.modulo.codigo]).sort(), [
    ['Pneus em uso','borracharia'],['Rodas (Condições / Parafusos)','manutencao_leves'],
  ])
  const photos = result(await admin.from('checklist_fotos').select('storage_path').eq('checklist_id',rows[0].id),'Fotos da tentativa')
  assert(photos.length>=2 && photos.length===new Set(photos.map(photo=>photo.storage_path)).size)
  console.log(plate + ': 1 checklist, 2 OS independentes, ' + photos.length + ' fotos únicas, ID ' + rows[0].id)
}

const defects = {
  'Pneus em uso':'Pneu em uso furado ou perdendo pressão',
  'Rodas (Condições / Parafusos)':'Roda danificada',
}

async function loseAndReplay(page, routePath, button, resultPath) {
  let lost
  let refused
  const discard = async route => {
    const request = route.request()
    if (lost || request.method()!=='POST' || !request.headers()['next-action']) return route.continue()
    const response = await route.fetch({timeout:40000})
    lost = response.status()
    const serialized = await response.text()
    if (serialized.includes('"ok":false')) {
      refused = serialized.match(/"error":"([^"]+)"/)?.[1] ?? 'Erro no envelope do servidor'
    }
    await route.abort('connectionreset')
  }
  await page.route(routePath,discard)
  try {
    await page.getByRole('button',{name:button,exact:true}).click()
    await page.getByText('Failed to fetch',{exact:true}).waitFor({timeout:35000})
    assert.equal(lost,200)
    assert(!refused, refused)
  } finally {
    await page.unroute(routePath,discard)
  }
  await page.reload({waitUntil:'domcontentloaded'})
  await page.getByRole('button',{name:'Retomar envio anterior',exact:true}).click()
  await page.waitForURL(url => resultPath.test(url.pathname),{timeout:28000,waitUntil:'domcontentloaded'})
}

async function online(browser, mobile) {
  const page = await login(browser, coordinator, mobile)
  const plate = mobile ? 'LMT-2I16' : 'RJK-2D39'
  const mark = 'SIMULAÇÃO 0312 · replay ' + (mobile ? 'mobile Gol' : 'desktop Fiorino')
  const routePath = mobile ? '/mobile/checklists/novo' : '/checklists/novo'
  const vehicle = await idsFor(plate)
  const targets = mobile ? defects : {
    'Pneus em uso':'Pneu em uso cortado, com bolha ou desgaste excessivo',
    'Rodas (Condições / Parafusos)':'Parafuso da roda solto, ausente ou danificado',
  }
  try {
    const existing = result(await admin.from('checklists').select('id').eq('veiculo_id',vehicle.id)
      .like('observacoes_gerais',mark + '%'), 'Consultar prova anterior')
    if (existing.length) {
      await assertAttempt(plate,mark)
      return
    }
    await page.goto(app + routePath + (mobile ? '?perfil=veiculo_leve_gol' : ''),{waitUntil:'domcontentloaded'})
    await page.getByText(plate,{exact:true}).first().click()
    const driverOption = page.locator('option[value="' + driver + '"]')
    if (await driverOption.count()) await driverOption.locator('..').selectOption(driver)
    else await page.getByText('Motorista de Homologacao',{exact:true}).click()
    if (mobile) {
      const type = page.locator('select').filter({has:page.locator('option[value=operacional]')})
      if (await type.count()) await type.selectOption('operacional')
      const context = page.locator('label').filter({hasText:/Contexto/}).locator('select')
      await context.waitFor()
      const choice = await context.locator('option').first().getAttribute('value')
      if (choice) await context.selectOption(choice)
    }
    await page.getByPlaceholder(mobile ? 'Ex.: 152340' : 'Ex: 152340')
      .fill(String((vehicle.km_atual ?? 20000)+1))
    const reason = page.getByPlaceholder(/KM lido no painel/)
    if (await reason.count()) await reason.fill('Simulação de reunião no banco local')
    await page.getByRole('button',{
      name: mobile ? 'Começar preenchimento' : 'Continuar para o checklist', exact:true,
    }).click()
    const finish = mobile ? 'Finalizar e enviar' : 'Finalizar checklist'
    await page.getByRole('button',{
      name:mobile ? /^(OK nos simples|Próxima etapa|Finalizar e enviar)$/ : /^(Conforme|Próxima categoria|Finalizar checklist)$/,
    }).first().waitFor()
    const verified = new Set()
    for (let step=0; step<9; step++) {
      if (mobile) {
        const conforme = page.getByRole('button',{name:'OK nos simples',exact:true})
        if (await conforme.count()) await conforme.click()
        for (const selected of await page.getByRole('button',{name:'OK',exact:true}).all()) {
          if (await selected.isVisible()) await selected.click()
        }
      } else {
        for (const conforme of await page.getByRole('button',{name:'Conforme',exact:true}).all()) {
          await conforme.click()
        }
      }
      for (const item of ['Cama (Carro Batedor)','Cones (Batedor)','Bandeirolas (Batedor)']) {
        const title = page.getByText(item,{exact:true})
        if (mobile && await title.count()) {
          await title.click()
          await title.locator('xpath=ancestor::*[.//button[normalize-space()="Avaria"]][1]')
            .getByRole('button',{name:'N/A',exact:true}).click()
        }
      }
      for (const [item, defect] of Object.entries(targets)) {
        const title = page.getByText(item,{exact:true})
        if (verified.has(item) || !await title.count()) continue
        if (mobile) await title.click()
        const button = mobile ? 'Avaria' : 'Não conforme'
        const controls = title.locator('xpath=ancestor::*[.//button[normalize-space()="' + button + '"]][1]')
        const card = mobile ? controls : controls.locator('xpath=..')
        await card.getByRole('button',{name:button,exact:true}).click()
        await card.getByRole('checkbox',{name:defect,exact:false}).check()
        await card.locator('textarea').fill('Simulação de reunião com foto e posição dianteira esquerda')
        if (mobile) await card.getByText('Adicionar',{exact:true}).click()
        const uploaded = mobile ? null : page.waitForResponse(response =>
          response.url().includes('/storage/v1/object/checklist-fotos/') && response.request().method()==='POST')
        await card.locator('input[type=file]').setInputFiles({name:'online-0312.png',mimeType:'image/png',buffer:png})
        if (mobile) {
          // O wizard mobile envia a foto na finalização.
          await card.getByText('1 foto adicionada',{exact:true}).waitFor()
        } else assert((await uploaded).ok())
        verified.add(item)
      }
      if (mobile) {
        const missing = page.getByText('Evidência fotográfica',{exact:true})
        for (let count=await missing.count(); count>0; count--) {
          const photo = missing.first().locator('xpath=../../../..')
          await photo.getByRole('button',{name:'Adicionar',exact:true}).click()
          await photo.locator('input[type=file]').setInputFiles({name:'conforme-0312.png',mimeType:'image/png',buffer:png})
          await missing.nth(count-1).waitFor({state:'detached'})
        }
      }
      const noDamage = page.getByText('SEM AVARIAS VISUAIS',{exact:true})
      if (await noDamage.count()) await noDamage.click()
      if (await page.getByRole('button',{name:finish,exact:true}).isVisible()) break
      const next = page.getByRole('button',{name:mobile ? 'Próxima etapa' : 'Próxima categoria',exact:true})
      if (!await next.count()) break
      const current = mobile ? await page.getByText(/ETAPA \d+ DE \d+/i).first().innerText() : ''
      await next.click()
      if (mobile) await page.getByText(current,{exact:true}).waitFor({state:'hidden'})
    }
    assert.equal(verified.size,2)
    const observations = mobile
      ? page.getByText('Observações gerais',{exact:true}).locator('xpath=..').locator('textarea')
      : page.getByPlaceholder('Alguma observação adicional sobre o veículo ou o checklist?')
    await observations.fill(mark)
    const actionRoute = url => url.origin===app && url.pathname===routePath
    await loseAndReplay(page,actionRoute,finish,mobile ? /\/finalizado\/[\da-f-]+$/ : /\/checklists\/[\da-f-]+$/)
    await assertAttempt(plate,mark)
  } catch (error) {
    const state = (await page.locator('body').innerText()).split('\n')
    console.error('Estado online:', state.filter(line =>
      /erro|falha|foto|avaria|pend.ncia|obrigat|Não foi possível|KM|Contexto|Motorista|Etapa/i.test(line)).slice(-16))
    throw error
  } finally {
    await page.context().close()
  }
}

async function offline(browser) {
  const page = await login(browser, coordinator, true)
  const mark = 'SIMULAÇÃO 0312 · replay offline Fiorino'
  const plate = 'RJK-2D39'
  try {
    const vehicle = await idsFor(plate)
    const existing = result(await admin.from('checklists').select('id').eq('veiculo_id',vehicle.id)
      .like('observacoes_gerais',mark + '%'), 'Consultar prova offline anterior')
    if (existing.length) {
      await assertAttempt(plate,mark,true)
      return
    }
    await page.goto(app + '/mobile/offline', { waitUntil:'domcontentloaded' })
    const option = page.locator('select option').filter({hasText:plate})
    await option.waitFor({state:'attached'})
    const select = option.locator('..')
    for (let retry=0; ; retry++) {
      await select.selectOption('')
      await select.selectOption(await option.getAttribute('value'))
      try {
        await page.getByText(/KM do servidor/).waitFor({timeout:1500})
        break
      } catch (error) {
        if (retry===6) throw error
      }
    }
    await page.getByRole('button',{name:'Preparar e abrir modo offline',exact:true}).click()
    await page.waitForURL(app + '/offline', { waitUntil:'domcontentloaded' })
    const draft = page.getByRole('button',{name:/RJK-2D39/}).first()
    await draft.waitFor()
    await page.context().setOffline(true)
    await draft.click()
    await page.locator('select').selectOption(driver)
    await page.getByRole('spinbutton').fill(String((vehicle.km_atual ?? 20000) + 1))
    await page.getByRole('button',{name:'Iniciar neste dispositivo',exact:true}).click()
    for (let step=0; step<12; step++) {
      if (await page.getByRole('button',{name:'Finalizar offline',exact:true}).isVisible()) break
      const heading = page.getByRole('heading',{level:1,name:/RJK-2D39/})
      await heading.waitFor()
      const label = await heading.innerText()
      for (const button of await page.getByRole('button',{name:'OK',exact:true}).all()) await button.click()
      for (const [item,defect] of Object.entries(defects)) {
        const title = page.getByRole('heading',{name:item,exact:true})
        if (!await title.count()) continue
        const card = title.locator('xpath=ancestor::article[1]')
        await card.getByRole('button',{name:'Avaria',exact:true}).click()
        await card.getByRole('checkbox',{name:defect,exact:false}).check()
        await card.locator('textarea').fill('Simulação com foto e posição dianteira esquerda')
      }
      const clean = page.getByRole('button',{name:'Sem avarias',exact:true})
      if (await clean.count()) await clean.click()
      for (const input of await page.locator('main input[type=file]').all()) {
        const slot = input.locator('xpath=..')
        if (!await slot.getByText('Evidência obrigatória pendente.',{exact:true}).count()) continue
        await input.setInputFiles({name:'offline-0312.png',mimeType:'image/png',buffer:png})
        await slot.getByRole('button',{name:'Remover foto',exact:true}).waitFor()
      }
      await page.getByRole('button',{name:'Continuar',exact:true}).click()
      await page.getByRole('heading',{level:1,name:label,exact:true}).waitFor({state:'hidden'})
    }
    await page.getByLabel('Observações gerais',{exact:true}).fill(mark)
    await page.getByRole('button',{name:'Finalizar offline',exact:true}).click()
    await page.getByRole('button',{name:'Voltar à fila',exact:true}).click()
    let lost
    let deliver
    const first = new Promise(resolve => { deliver = resolve })
    const trim = async route => {
      const request = route.request()
      if (lost || request.method()!=='POST' || !request.headers()['next-action']) return route.continue()
      const remote = await route.fetch({timeout:35000})
      lost = remote.status()
      await route.abort('connectionreset')
      deliver(lost)
    }
    await page.route(app + '/offline',trim)
    await page.context().setOffline(false)
    const status = await Promise.race([first, new Promise((_,reject)=>setTimeout(()=>reject(new Error('Sem resposta offline em 50 s')),50000))])
    assert.equal(status,200)
    await page.unroute(app + '/offline',trim)
    await page.getByRole('button',{name:'Tentar novamente',exact:true}).click()
    await page.getByText(/^Sincronizado(?: · |$)/).first().waitFor({timeout:28000})
    await assertAttempt(plate,mark,true)
  } catch (error) {
    console.error('Estado da Fiorino offline:', (await page.locator('body').innerText()).split('\n')
      .filter(line => /erro|falha|foto|avaria|conflito|obrigat|Não foi possível/i.test(line)).slice(-14))
    throw error
  } finally {
    await page.context().close()
  }
}

assert(password)
const browser = await chromium.launch({headless:true,channel:'msedge'})
try {
  if (process.argv[2]==='offline') await offline(browser)
  else if (['desktop','mobile'].includes(process.argv[2])) await online(browser,process.argv[2]==='mobile')
  else {
    await queueAndTimeline(browser, 'qa-demo-leves', '/manutencao-leves/os', 'manutencao_leves')
    await queueAndTimeline(browser, 'qa-fluxo-borracharia', '/borracharia/os', 'borracharia')
  }
} finally {
  await browser.close()
}
