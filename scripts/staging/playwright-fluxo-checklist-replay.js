/* global Buffer */
// Execute no Playwright run-code, com a página já autenticada no app local.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions -- run-code avalia esta função.
async (page) => {
  const appOrigin = new URL(page.url()).origin
  if (!['http://127.0.0.1:4317', 'http://127.0.0.1:4326'].includes(appOrigin)) {
    throw new Error('Abra somente o app local de homologação antes de executar o replay.')
  }
  const path = `${appOrigin}/mobile/checklists/novo`

  await page.goto(path)
  await page.getByText('HML-CAV-002', { exact: true }).click()
  const driver = page.locator('select option').filter({ hasText: 'Motorista de Homologacao' })
  if (await driver.count()) {
    await driver.locator('..').selectOption(await driver.getAttribute('value'))
  } else {
    await page.getByText('Motorista de Homologacao', { exact: true }).click()
  }
  await page.locator('select').filter({ has: page.locator('option[value=operacional]') })
    .selectOption('operacional')
  await page.getByPlaceholder('Ex.: 152340').fill('100004')
  const reason = page.getByPlaceholder(/KM lido no painel/)
  if (await reason.count()) await reason.fill('Homologação local com KM fictício lido no painel')
  await page.getByRole('button', { name: 'Começar preenchimento' }).click()

  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const context = canvas.getContext('2d')
    context.fillRect(0, 0, 128, 128)
    context.fillStyle = '#fff'
    context.fillText('QA FICTICIO', 15, 35)
    return canvas.toDataURL().split(',')[1]
  })
  const photo = (name) => ({ name: `qa-${name}.png`, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })

  async function openNonconformity(name) {
    const title = page.getByText(name, { exact: true })
    await title.click()
    const card = title.locator('xpath=ancestor::*[.//button[normalize-space()="Avaria"]][1]')
    await card.getByRole('button', { name: 'Avaria', exact: true }).click()
    return card
  }

  async function addNonconformityPhoto(card, name) {
    await card.locator('textarea').fill(`QA replay: ${name}`)
    await card.getByText('Adicionar', { exact: true }).click()
    await card.locator('input[type=file]').setInputFiles(photo(name))
    await card.getByText('1 foto adicionada', { exact: true }).waitFor()
  }

  await page.getByRole('button', { name: 'OK nos simples' }).click()
  for (const [item, defect] of [
    ['Painel', 'Painel ou instrumentação com falha'],
    ['Bancos', 'Banco danificado ou ajuste inoperante'],
  ]) {
    const card = await openNonconformity(item)
    await card.getByText(defect, { exact: true }).click()
    await addNonconformityPhoto(card, item)
  }
  for (let step = 0; step < 2; step++) {
    await page.getByRole('button', { name: 'Próxima etapa' }).click()
    await page.getByRole('button', { name: 'OK nos simples' }).click()
  }
  const tires = await openNonconformity('Pneus')
  for (const label of ['Esquerdo', '1º eixo', 'Externo', 'Desgaste irregular']) {
    await tires.getByText(label, { exact: true }).click()
  }
  await addNonconformityPhoto(tires, 'Pneus')
  for (const label of ['Frente do cavalo', 'Lado direito', 'Lado esquerdo', 'Parte traseira']) {
    const title = page.getByText(`Foto - ${label}`, { exact: true })
    const card = title.locator('xpath=../../../..')
    await title.locator('xpath=../../..').getByRole('button').click()
    await card.locator('input[type=file]').setInputFiles(photo(label))
    await card.getByText('Evidência adicionada').waitFor()
  }
  await page.getByText('Observações gerais', { exact: true }).locator('xpath=..')
    .locator('textarea').fill('QA Fluxo mobile: replay com três reprovações')

  let discardedStatus
  const discardResponse = async (route) => {
    const request = route.request()
    if (discardedStatus || request.method() !== 'POST' || !request.headers()['next-action']) {
      await route.continue()
      return
    }
    const response = await route.fetch({ timeout: 30000 })
    discardedStatus = response.status()
    await route.abort('connectionreset')
  }
  await page.route(path, discardResponse)
  const submit = page.getByRole('button', { name: 'Finalizar e enviar' })
  try {
    await submit.click()
    await page.getByText('Failed to fetch', { exact: true }).waitFor({ timeout: 25000 })
    if (discardedStatus !== 200) throw new Error(`Resposta original inesperada: ${discardedStatus}`)
  } finally {
    await page.unroute(path, discardResponse)
  }
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Retomar envio anterior', exact: true }).click()
  await page.waitForURL('**/finalizado/**', { timeout: 20000 })
  return { discardedStatus, resultUrl: page.url() }
}
