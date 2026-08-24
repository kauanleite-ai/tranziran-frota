const port = process.argv[2]
const reload = process.argv.includes('--reload')

if (!port) {
  throw new Error('Informe a porta de remote debugging do Chrome.')
}

const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) =>
  response.json()
)
const target = targets.find((item) => item.type === 'page')

if (!target) throw new Error('Target de página não encontrado.')

const socket = new WebSocket(target.webSocketDebuggerUrl)
const pending = new Map()
let commandId = 0

socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  const resolver = pending.get(message.id)
  if (!resolver) return
  pending.delete(message.id)
  resolver(message)
})

await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true })
  socket.addEventListener('error', reject, { once: true })
})

function command(method, params = {}) {
  commandId += 1
  const id = commandId
  socket.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve) => pending.set(id, resolve))
}

await command('Runtime.enable')
await new Promise((resolve) => setTimeout(resolve, 8000))

if (reload) {
  await command('Page.reload', { ignoreCache: false })
  await new Promise((resolve) => setTimeout(resolve, 8000))
}

const evaluation = await command('Runtime.evaluate', {
  expression: `JSON.stringify({
    text: document.body?.innerText || '',
    controller: Boolean(navigator.serviceWorker?.controller)
  })`,
  returnByValue: true,
})
const result = JSON.parse(evaluation.result.result.value)

process.stdout.write(
  JSON.stringify({
    offlineShell: result.text.includes('Operação offline'),
    emptyState: result.text.includes('Nenhum snapshot disponível'),
    connectionError: result.text.includes('ERR_CONNECTION_REFUSED'),
    serviceWorkerController: result.controller,
    textPreview: result.text.slice(0, 240),
  })
)

socket.send(JSON.stringify({ id: ++commandId, method: 'Browser.close' }))
