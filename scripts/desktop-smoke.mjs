import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'

const executable = process.argv[2] ?? 'src-tauri/target/debug/rscope.exe'
const portServer = createServer().listen(0, '127.0.0.1')
await once(portServer, 'listening')
const { port } = portServer.address()
await new Promise((resolve, reject) => portServer.close(error => error ? reject(error) : resolve()))
let child
let socket
let serial = 0
const pending = new Map()

async function waitFor(probe, message, timeout = 45_000) {
  const until = Date.now() + timeout
  while (Date.now() < until) {
    const result = await probe()
    if (result) return result
    await delay(250)
  }
  throw new Error(message)
}
function send(method, params = {}) {
  const id = ++serial
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
}
async function js(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
  return response.result.value
}
async function start() {
  child = spawn(executable, [], {
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=' + port },
    windowsHide: false,
    stdio: 'ignore',
  })
  const endpoint = await waitFor(async () => {
    try {
      const pages = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json())
      return pages.find(p => p.type === 'page')?.webSocketDebuggerUrl
    } catch { return false }
  }, 'RSCOPE WebView did not open.')
  socket = new WebSocket(endpoint)
  await once(socket, 'open')
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data)
    const waiter = pending.get(message.id)
    if (!waiter) return
    pending.delete(message.id)
    if (message.error) waiter.reject(new Error(message.error.message))
    else waiter.resolve(message.result)
  })
  await waitFor(() => js('!!document.querySelector(".toolbar form button:not(:disabled)")'), 'Toolbar did not initialize.')
}
async function stop() {
  socket?.close()
  if (child && child.exitCode === null && child.signalCode === null) {
    const exit = once(child, 'exit')
    child.kill()
    await exit
  }
}
async function click(label) {
  await waitFor(() => js(`(() => {
    const button = [...document.querySelectorAll('button')].find(b => !b.disabled && (b.getAttribute('aria-label') === ${JSON.stringify(label)} || b.textContent.trim() === ${JSON.stringify(label)}))
    button?.click()
    return Boolean(button)
  })()`), 'Missing button ' + label, 5_000)
}
async function exerciseCamera() {
  await send('Page.enable')
  const bounds = await js(`(() => {
    const rect = document.querySelector('canvas').getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height }
  })()`)
  const { x, y } = bounds
  const clip = { x: x - 65, y: y - 65, width: 130, height: 130, scale: 1 }
  const image = async () => (await send('Page.captureScreenshot', { format: 'png', clip })).data
  const before = await image()
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + 85, y: y + 24, button: 'left', buttons: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 85, y: y + 24, button: 'left', buttons: 0, clickCount: 1 })
  await delay(350)
  assert.notEqual(await image(), before, 'Dragging did not change the rendered camera view.')
  const afterOrbit = await image()
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -210 })
  await delay(350)
  assert.notEqual(await image(), afterOrbit, 'Zooming did not change the rendered camera view.')
  await click('Reset camera')
}
async function submit(domain) {
  await js(`(() => {
    const input = document.querySelector('input[aria-label="Public domain"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(domain)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await click('Investigate')
}
async function invoke(command, argumentsExpression = '{}') {
  return js(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)}, ${argumentsExpression})`)
}

try {
  await start()
  await click('Investigation')
  assert(await waitFor(() => js('!!document.querySelector("canvas")?.getContext("webgl2")'), 'WebGL 2 globe unavailable.'))
  if (await js(`!!document.querySelector('[aria-label="Pause rotation"]')`)) await click('Pause rotation')
  await exerciseCamera()
  await click('Resume rotation')
  await click('Toggle navigation')
  assert(await js('document.querySelector(".shell").classList.contains("expanded")'))
  await click('Toggle navigation')
  await click('Toggle inspector')
  assert(await js('!document.querySelector(".inspector")'))
  await click('Toggle inspector')
  await click('Toggle activity panel')
  assert(await js('!document.querySelector(".bottom")'))
  await click('Toggle activity panel')
  await click('Security (planned)')
  assert(await js('document.querySelector("main").innerText.includes("This module is planned.")'))
  await click('Close Security')
  await submit('https://example.com')
  await waitFor(() => js('document.querySelector("[role=alert]")?.textContent.includes("domain name")'), 'Invalid domain was accepted.')
  await submit('example.com')
  await waitFor(() => js('!!document.querySelector(".event-list i.started")'), 'Progressive stage events were absent.')
  const run = await waitFor(async () => {
    const latest = (await invoke('history')).at(0)
    return latest?.domain === 'example.com' && latest.status === 'completed' && latest
  }, 'Real investigation did not settle.', 120_000)
  const events = await invoke('events', JSON.stringify({ id: run.id }))
  const find = stage => events.find(e => e.stage === stage && e.status !== 'started')
  assert(find('DNS')?.data?.observations?.some(row => row.type === 'A' && row.answers?.length), 'Real A records missing.')
  assert(find('Registration')?.data?.record?.ldhName?.toLowerCase() === 'example.com', 'Real RDAP record missing.')
  assert(find('Web')?.data?.https?.chain?.some(row => row.status >= 200 && row.certificate?.subject), 'Real HTTPS/TLS certificate missing.')
  const hosts = find('Hosting')?.data?.records ?? []
  const geoHosts = hosts.filter(h => typeof h.geo?.record?.latitude === 'number' && typeof h.geo?.record?.longitude === 'number')
  console.log('Collector states:', events.filter(e => e.status !== 'started').map(e => [e.stage, e.status, e.data?.message].filter(Boolean)))
  console.log('Address observations with GeoIP:', geoHosts.length)
  if (geoHosts.length) assert(await js('document.querySelector(".scene-foot").textContent.includes("GeoIP relationships")'))
  else assert(await js('!document.querySelector(".scene-foot").textContent.includes("GeoIP relationships")'))
  await click('Relationships')
  assert(await js('!!document.querySelector(".relationships button")'))
  await js('document.querySelector(".relationships button").click()')
  assert(await js('!!document.querySelector(".inspection .evidence")'))
  await submit('iana.org')
  await waitFor(() => js('!!document.querySelector(".event-list i.started")'), 'Cancellation run did not start.')
  await click('Cancel')
  await waitFor(async () => (await invoke('history')).at(0)?.status === 'cancelled', 'Cancellation did not persist.')
  await stop()
  await start()
  assert((await invoke('history')).some(r => r.id === run.id && r.status === 'completed'))
  assert.deepEqual(await invoke('events', JSON.stringify({ id: run.id })), events)
  await click('History')
  await click('example.com')
  await waitFor(() => js('!!document.querySelector(".investigation .stages .completed")'), 'Stored investigation did not reopen.')
  await click('Timeline')
  await click('Replay')
  await waitFor(() => js('!!document.querySelector(".event-list button")'), 'Stored replay did not advance.')
  console.log('RSCOPE Windows desktop smoke test passed.')
} finally {
  await stop()
}
