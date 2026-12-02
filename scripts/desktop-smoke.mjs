import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'

const executable = process.argv[2] ?? 'target/debug/rscope.exe'
const profile = await mkdtemp(join(tmpdir(), 'rscope-smoke-'))
const portServer = createServer().listen(0, '127.0.0.1')
await once(portServer, 'listening')
const { port } = portServer.address()
await new Promise((resolve, reject) => portServer.close(error => error ? reject(error) : resolve()))
let child
let socket
let serial = 0
const pending = new Map()
const rendererErrors = []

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
    env: { ...process.env, RSCOPE_DATA_DIR: profile, WEBVIEW2_USER_DATA_FOLDER: join(profile, 'WebView2'), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=' + port },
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
    if (message.method === 'Runtime.exceptionThrown') {
      const error = message.params.exceptionDetails
      rendererErrors.push(error.exception?.description ?? error.text)
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      rendererErrors.push(message.params.args.map(arg => arg.description ?? arg.value).join(' '))
    }
    const waiter = pending.get(message.id)
    if (!waiter) return
    pending.delete(message.id)
    if (message.error) waiter.reject(new Error(message.error.message))
    else waiter.resolve(message.result)
  })
  await send('Runtime.enable')
  await waitFor(() => js('!!document.querySelector(".toolbar form .icon-button:not(:disabled)")'), 'Toolbar did not initialize.')
  if (process.env.RSCOPE_EXPECT_VERSION) {
    assert.equal(await invoke('plugin:app|version'), process.env.RSCOPE_EXPECT_VERSION)
    assert(await js(`document.querySelector('footer').textContent.endsWith(${JSON.stringify(process.env.RSCOPE_EXPECT_VERSION)})`))
  }
}
async function stop(requireGraceful = false) {
  socket?.close()
  if (child && child.exitCode === null && child.signalCode === null) {
    const exit = once(child, 'exit')
    const closer = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `$app = Get-Process -Id ${child.pid} -ErrorAction SilentlyContinue; if ($app) { [void]$app.CloseMainWindow() }`],
    { windowsHide: true, stdio: 'ignore' })
    const closed = await Promise.race([exit.then(([code]) => code === 0), delay(8_000, false, { ref: false })])
    if (!closed && child.exitCode === null && child.signalCode === null) {
      child.kill()
      await exit
    }
    if (closer.exitCode === null && closer.signalCode === null) closer.kill()
    if (requireGraceful) assert(closed, 'Desktop application did not close normally.')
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
  await waitFor(() => js('document.querySelector("canvas")?.getBoundingClientRect().width > 420'), 'Globe viewport did not lay out.')
  await delay(450)
  const bounds = await js(`(() => {
    const rect = document.querySelector('canvas').getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height }
  })()`)
  const { x, y } = bounds
  const clip = { x: x - 65, y: y - 65, width: 130, height: 130, scale: 1 }
  const image = async () => createHash('sha256').update((await send('Page.captureScreenshot', { format: 'png', clip })).data).digest('hex')
  const before = await image()
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  for (let i = 1; i <= 5; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + i * 17, y: y + i * 5, button: 'left', buttons: 1 })
    await delay(40)
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 85, y: y + 25, button: 'left', buttons: 0, clickCount: 1 })
  await waitFor(async () => await image() !== before, 'Dragging did not change the rendered camera view.', 5_000)
  await delay(500)
  const afterOrbit = await image()
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -210 })
  await waitFor(async () => await image() !== afterOrbit, 'Zooming did not change the rendered camera view.', 5_000)
  await click('Reset camera')
}
async function screenshot(name) {
  if (!process.env.RSCOPE_SCREENSHOT_DIR) return
  const image = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(process.env.RSCOPE_SCREENSHOT_DIR, name + '.png'), Buffer.from(image.data, 'base64'))
}
async function enter(selector, value) {
  await js(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
}
async function key(selector, key, options = {}) {
  await js(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: ${JSON.stringify(key)}, ...${JSON.stringify(options)} }))`)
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
  assert.equal((await invoke('geo_dataset_status')).state, 'unavailable')
  const dataset = JSON.stringify({ provider: 'Loopback test fixture', version: '1', license: 'Test fixture',
    expires_at: '2099-01-01T00:00:00Z', records: [{ prefix: '192.0.2.0/24', latitude: 1, longitude: 1 }] })
  const sha256 = createHash('sha256').update(dataset).digest('hex')
  assert.equal((await invoke('install_geo_dataset', JSON.stringify({ document: dataset, sha256 }))).state, 'ready')
  const rejected = await js(`window.__TAURI_INTERNALS__.invoke('install_geo_dataset', ${JSON.stringify({ document: dataset, sha256: '0'.repeat(64) })}).then(() => '', error => String(error))`)
  assert.match(rejected, /SHA-256/)
  await click('Settings')
  await js('document.querySelector(".setting input").click()')
  await waitFor(async () => (await invoke('preferences')).geo === false, 'Startup location preference did not persist.')
  await click('Domains')
  assert(await waitFor(() => js('!!document.querySelector("canvas")?.getContext("webgl2")'), 'WebGL 2 globe unavailable.'))
  await waitFor(() => js('document.querySelector(".scene-foot")?.textContent.includes("Public location unavailable")'), 'Local map marker did not clear.')
  if (await js(`!!document.querySelector('[aria-label="Pause rotation"]')`)) await click('Pause rotation')
  await exerciseCamera()
  await delay(1100)
  await screenshot('overview')
  await waitFor(() => js('document.querySelector(".geographic-labels")?.dataset.lod === "continent"'), 'Distant globe labels did not collapse.')
  const center = await js('(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()')
  const zoom = async () => send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...center, deltaX: 0, deltaY: -120 })
  for (let i = 0; i < 5 && await js('document.querySelector(".geographic-labels").dataset.lod === "continent"'); i++) { await zoom(); await delay(125) }
  await waitFor(() => js('document.querySelector(".geographic-labels")?.dataset.lod === "country"'), 'Medium globe labels did not activate.')
  for (let i = 0; i < 12 && await js('document.querySelector(".geographic-labels").dataset.lod !== "city"'); i++) { await zoom(); await delay(125) }
  await waitFor(() => js('document.querySelector(".geographic-labels")?.dataset.lod === "city"'), 'Close globe city detail did not activate.', 7_000)
  await waitFor(() => js('!!document.querySelector(".geographic-labels[data-lod=city] span:not([hidden])")'), 'Expected populated-place labels at the initial camera position.', 5_000)
  await click('Reset camera')
  await click('Resume rotation')
  await waitFor(() => js('document.querySelector(".geographic-labels")?.dataset.lod === "continent"'), 'Camera reset did not restore distant globe.')
  await key('body', 'k', { ctrlKey: true })
  await waitFor(() => js('!!document.querySelector(".command-palette[open] input:focus")'), 'Ctrl+K did not focus global search.')
  await enter('.command-input input', 'Globe')
  await key('.command-input input', 'ArrowDown')
  await key('.command-input input', 'Enter')
  await waitFor(() => js('!document.querySelector(".command-palette[open]")'), 'Enter did not close global search.')
  await click('Domains')
  await key('body', 'k', { ctrlKey: true })
  await key('.command-input input', 'Escape')
  await waitFor(() => js('!document.querySelector(".command-palette[open]")'), 'Escape did not close global search.')
  assert(await js('document.querySelector(".domain-meta").textContent.includes("Search for a public domain")'))

  const sidebarWidth = await js('document.querySelector(".rail").offsetWidth')
  await click('Toggle navigation')
  await waitFor(() => js('document.querySelector(".rail").offsetWidth !== ' + sidebarWidth), 'Sidebar did not animate its width.')
  await waitFor(() => js(`(() => {
    const search = document.querySelector('.toolbar form .icon-button')
    const rail = document.querySelector('.shell:not(.expanded) .rail nav [aria-current=page]')
    return [search, rail].every(button => {
      const outer = button?.getBoundingClientRect()
      const icon = button?.querySelector('svg')?.getBoundingClientRect()
      return outer && icon && Math.abs((outer.left + outer.right) - (icon.left + icon.right)) <= 2 &&
        Math.abs((outer.top + outer.bottom) - (icon.top + icon.bottom)) <= 2
    })
  })()`), 'Search and collapsed navigation icons were not centered.')
  await waitFor(() => js('(() => { const rail = document.querySelector(".shell:not(.expanded) .rail"); const nav = rail.querySelector("nav"); nav.style.maxHeight = "190px"; const bounds = rail.getBoundingClientRect(); return nav.scrollHeight > nav.clientHeight && [...rail.querySelectorAll("nav button > svg, .brand-icon, .rail-toggle > svg")].every(icon => { const box = icon.getBoundingClientRect(); return Math.abs(bounds.left + bounds.right - box.left - box.right) <= 2 }) })()'), 'Collapsed icons drifted from the sidebar axis when navigation overflowed.')
  await js('document.querySelector(".rail nav").style.removeProperty("max-height")')
  await click('Toggle navigation')
  await waitFor(() => js('document.querySelector(".rail").offsetWidth === ' + sidebarWidth), 'Sidebar did not restore its width.')
  assert(await js('parseFloat(getComputedStyle(document.querySelector(".shell")).transitionDuration) > 0'))
  await js(`document.querySelector('.rail nav button[aria-label="Domains"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))`)
  await waitFor(() => js('document.querySelector(".toolbar-hint").textContent === "Domains"'), 'Toolbar did not display the hovered action.')
  assert(await js(`document.querySelector('.expanded .rail nav button[aria-label="Domains"] .rail-label')?.textContent === 'Domains'`))
  await click('Toggle inspector')
  assert(await js('!document.querySelector(".inspector")'))
  await click('Toggle inspector')
  await click('Toggle activity panel')
  assert(await js('!document.querySelector(".bottom")'))
  await click('Toggle activity panel')
  const destinations = await js(`[...document.querySelectorAll('.rail nav button')].map(b => ({
    label: b.getAttribute('aria-label'), id: b.dataset.navigationId, route: b.dataset.destination,
    icon: b.querySelector('svg').innerHTML, badge: b.querySelector('.coming-soon-badge')?.textContent
  }))`)
  assert.equal(destinations.length, 14)
  for (const key of ['id', 'route', 'icon']) assert.equal(new Set(destinations.map(item => item[key])).size, 14)
  assert.deepEqual(destinations.filter(item => !item.badge).map(item => item.label), ['Domains', 'History', 'Settings'])
  const planned = destinations.filter(item => item.badge === 'COMING SOON')
  assert.equal(planned.length, 11)
  const tabsBeforePreviews = await js('document.querySelectorAll(".tabs [role=tab]").length')
  for (const entry of planned) {
    await click(entry.label)
    await waitFor(() => js('document.querySelector(".coming-soon-dialog[open] h1")?.textContent === ' + JSON.stringify(entry.label.replace(' (COMING SOON)', ''))), 'Planned destination did not open its information dialog: ' + entry.label, 8_000)
    assert(await js('document.querySelector(".coming-soon-dialog").textContent.includes("not available yet")'))
    assert.equal(await js('document.querySelectorAll(".tabs [role=tab]").length'), tabsBeforePreviews)
    await click('Close module preview')
    await waitFor(() => js('!document.querySelector(".coming-soon-dialog[open]") && !document.querySelector(".coming-soon-dialog h1")'), 'Module preview did not close.')
  }
  await click('Toggle navigation')
  await waitFor(() => js('!document.querySelector(".shell").classList.contains("expanded")'), 'Sidebar did not collapse.')
  assert.equal(await js(`document.querySelector('[data-navigation-id="network"]').title`), 'Network (COMING SOON)')
  await click('Toggle navigation')
  await click('New investigation')
  assert(await js('document.activeElement?.id === "domain-search-input"'))
  await click('History')
  await click('Domains')
  await js(`document.querySelector('.tabs [aria-selected=true]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 160, clientY: 60 }))`)
  await click('Close tabs to the right')
  assert.equal(await js('document.querySelectorAll(".tabs [role=tab]").length'), 1)
  await send('Performance.enable')

  await submit('https://example.com')
  await waitFor(() => js('document.querySelector("[role=alert]")?.textContent.includes("domain name")'), 'Invalid domain was accepted.')
  await waitFor(() => js('!!document.querySelector(".geographic-labels")?.dataset.lod'), 'Globe did not remount after closing workspace tabs.')
  const currentCenter = await js('(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()')
  for (let i = 0; i < 9 && await js('document.querySelector(".geographic-labels")?.dataset.lod === "continent"'); i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...currentCenter, deltaX: 0, deltaY: -120 })
    await delay(125)
  }
  await waitFor(() => js('["country","city"].includes(document.querySelector(".geographic-labels")?.dataset.lod)'), 'Could not zoom before testing investigation camera reset.')
  await submit('example.com')
  await waitFor(() => js('!!document.querySelector(".event-list i.started")'), 'Progressive stage events were absent.')
  const duplicate = await js(`window.__TAURI_INTERNALS__.invoke('investigate', {
    input: 'example.com', id: crypto.randomUUID()
  }).then(() => '', error => String(error))`)
  assert.match(duplicate, /Finish or cancel the current investigation/)

  await waitFor(() => js('document.querySelector(".geographic-labels")?.dataset.lod === "continent"'), 'New investigation did not reset the globe camera.')
  const run = await waitFor(async () => {
    const latest = (await invoke('history')).at(0)
    return latest?.domain === 'example.com' && latest.status === 'completed' && latest
  }, 'Real investigation did not settle.', 120_000)
  const events = await invoke('events', JSON.stringify({ id: run.id }))
  const unified = await invoke('investigation_snapshot', JSON.stringify({ id: run.id }))
  assert.equal(unified.schema_version, '1.0')
  assert.equal(unified.target.normalized, 'example.com')
  assert(unified.observations.some(observation => observation.kind === 'dns.answer'))
  assert(unified.observations.some(observation => observation.kind === 'http.response'),
    'HTTP evidence missing: ' + JSON.stringify(unified.errors.filter(item => item.collector_id === 'Web')))
  assert(unified.relationships.some(relationship => relationship.kind === 'presents_certificate'))
  assert(unified.evidence.every(record => record.storage === 'referenced' && record.blob_id.startsWith('event:')))
  const find = stage => events.find(e => e.stage === stage && e.status !== 'started')
  assert(find('DNS')?.data?.observations?.some(row => row.type === 'A' && row.answers?.length), 'Real A records missing.')
  assert(find('Registration')?.data?.record?.ldhName?.toLowerCase() === 'example.com', 'Real RDAP record missing.')
  assert(find('Web')?.data?.https?.chain?.some(row => row.status >= 200 && row.certificate?.subject), 'Real HTTPS/TLS certificate missing.')
  const hosts = find('Hosting')?.data?.records ?? []
  const geoHosts = hosts.filter(h => typeof h.geo?.record?.latitude === 'number' && typeof h.geo?.record?.longitude === 'number')
  console.log('Collector states:', events.filter(e => e.status !== 'started').map(e => [e.stage, e.status, e.data?.message].filter(Boolean)))
  console.log('Address observations with GeoIP:', geoHosts.length)
  const { metrics } = await send('Performance.getMetrics')
  console.log('WebView snapshot:', Object.fromEntries(metrics.filter(({ name }) => ['JSHeapUsedSize', 'Nodes', 'TaskDuration'].includes(name)).map(metric => [metric.name, metric.value])))
  if (geoHosts.length) assert(await js('document.querySelector(".scene-foot").textContent.includes("GeoIP relationships")'))
  else assert(await js('!document.querySelector(".scene-foot").textContent.includes("GeoIP relationships")'))
  const distinctAddresses = [...new Set(find('DNS').data.observations.flatMap(row => (row.answers ?? []).filter(a => [1, 28].includes(a.type)).map(a => a.data)))]
  assert(distinctAddresses.filter(ip => !ip.includes(':')).length > 1, 'Expected multiple observed IPv4 addresses.')
  assert(distinctAddresses.some(ip => ip.includes(':')), 'Expected observed IPv6 addresses.')
  assert(find('DNS').data.observations.some(row => row.type === 'NS' && row.answers?.length), 'Expected an observed NS record.')
  assert(find('Web').data.https.chain.some(row => row.certificate?.validity === 'valid'), 'Expected valid TLS leaf evidence.')
  for (const ip of distinctAddresses) assert(await js(`document.querySelector(".domain-meta").textContent.includes(${JSON.stringify(ip)})`), 'Address absent from investigation header: ' + ip)
  await screenshot('investigation')
  if (process.env.RSCOPE_SCREENSHOT_DIR) {
    await js(`document.querySelector('.domain-tools button[aria-label="Globe"]').click()`)
    await waitFor(() => js(`document.querySelector('.tabs [aria-selected=true]')?.textContent === 'Globe' && !!document.querySelector('.scene canvas')`), 'Saved globe did not open.')
    if (geoHosts.length) {
      await waitFor(() => js(`document.querySelector('.scene-foot')?.textContent.includes('GeoIP relationships')`), 'Saved location evidence did not render.')
    }
    await delay(300)
    await screenshot('globe')
    await click('Domains')
  }
  for (const view of ['DNS Records','IP & ASN','HTTP / HTTPS','TLS Certificates','Technology','Subdomains','Mail','Evidence']) {
    await click(view)
    await waitFor(() => js('document.querySelector(".domain-evidence h2")?.textContent === ' + JSON.stringify(view)), 'Contextual view did not open: ' + view)
    if (['DNS Records','IP & ASN','HTTP / HTTPS','TLS Certificates','Mail','Evidence'].includes(view)) {
      await waitFor(() => js('!!document.querySelector(".domain-evidence button")'), 'Recorded evidence was not displayed: ' + view)
    }
  }
  for (const section of ['ASN & BGP', 'Hosting', 'CDN, Proxy & WAF', 'Sources & Datasets', 'Investigation History', 'Relationships & Graph']) {
    await click(section)
    const heading = section === 'Investigation History' ? 'Investigation history' : section
    await waitFor(() => js('document.querySelector(".domain-evidence h2")?.textContent === ' + JSON.stringify(heading)), 'Domains section did not open: ' + section)
    if (section === 'Sources & Datasets') {
      assert(await js('!!document.querySelector(".progress .geo-dataset-form") && !!document.querySelector(".progress .relationships button")'))
    }
  }
  await click('DNS Records')
  await js('document.querySelector(".domain-evidence button").click()')
  await waitFor(() => js('!!document.querySelector(".dns-answer")'), 'Contextual DNS evidence was not inspectable.')
  if (process.env.RSCOPE_SCREENSHOT_DIR) await delay(900)
  await screenshot('inspector')
  await click('Overview')
  await click('Investigation topology')
  assert.equal(await js('document.querySelector(".rail nav [aria-current=page]")?.dataset.navigationId'), 'investigations')
  await waitFor(() => js('document.querySelectorAll(".device-labels span:not([hidden])").length > 3'), 'Isometric nodes were outside the rendered viewport.')
  await delay(550)
  const meshPoint = await js('(() => { const r = document.querySelector(".device-labels span").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 + 15 } })()')
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...meshPoint, button: 'none', buttons: 0 })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...meshPoint, button: 'left', buttons: 1, clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...meshPoint, button: 'left', buttons: 0, clickCount: 1 })
  await waitFor(() => js('document.querySelector(".inspection h2")?.textContent === "example.com"'), 'Isometric selection did not inspect evidence.', 5_000)
  await click('Reset infrastructure camera')
  await delay(900)
  await screenshot('topology')
  if (process.env.RSCOPE_SCREENSHOT_DIR) {
    await click('HTTP endpoint')
    await waitFor(() => js('document.querySelector(".inspection h2")?.textContent === "HTTP endpoint"'), 'HTTP evidence did not open in topology.')
    await delay(400)
    await screenshot('release-overview')
    await js('[...document.querySelectorAll(".infrastructure .topology-nodes button")].find(button => button.textContent === "example.com").click()')
  }
  await click('Focus infrastructure object')
  await click('Show 2D topology')
  await waitFor(() => js('document.querySelectorAll(".intelligence-graph line").length > 0'), 'Canonical relationships did not render in 2D.')
  assert(await js('document.querySelector(".intelligence-graph button[aria-pressed=true]")?.textContent === "example.com"'), '2D did not preserve the focused 3D entity.')
  await js('[...document.querySelectorAll(".intelligence-graph button")].find(button => button.textContent === "example.com").click()')
  assert.equal(await js('document.querySelector(".inspection h2")?.textContent'), 'example.com')
  await click('Show 3D topology')
  await click('Close Investigation topology')
  await waitFor(() => js('!document.querySelector(".infrastructure canvas")'), 'Closed topology retained a canvas.')
  await click('Domains')
  await click('View JSON')
  await click('Expand all')
  await waitFor(() => js('document.querySelector(".json-tree").textContent.includes("sequence")'), 'JSON did not render evidence fields.')
  await enter('.json-tools input', 'example.com')
  await waitFor(() => js('document.querySelector(".json-tree").textContent.includes("example.com")'), 'JSON search missed observed evidence.')
  await click('Formatted')
  await waitFor(() => js('document.querySelector(".json-raw")?.value.includes("example.com")'), 'JSON worker did not format evidence.')
  if (process.env.RSCOPE_SCREENSHOT_DIR) {
    await enter('.json-tools input', '')
    await screenshot('json-explorer')
  }
  await click('Raw')
  await waitFor(() => js('document.querySelector(".json-raw")?.value.startsWith("[{")'), 'Raw JSON was unavailable.')
  await js(`(() => { const select = document.querySelector('.json-tools select'); select.value = 'snapshot'; select.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  await waitFor(() => js('document.querySelector(".json-raw")?.value.includes("schema_version")'), 'Unified snapshot JSON was unavailable.')
  await click('Close JSON')
  await click('History')
  await waitFor(() => js('!!document.querySelector(".history-row")?.textContent.includes("example.com")'), 'Completed run absent from History.')
  await screenshot('history')
  await click('Domains')
  await js('document.querySelector(".event-list").scrollTop = 45')
  await waitFor(() => js('document.querySelector(".event-list").dataset.scrolling === "true"'), 'Scrolling did not reveal the scrollbar.')
  await waitFor(() => js('!document.querySelector(".event-list").hasAttribute("data-scrolling")'), 'Scrollbar did not hide after idle.')
  await waitFor(() => js('Number(getComputedStyle(document.querySelector(".event-list")).getPropertyValue("--scroll-visibility")) === 0'), 'Scrollbar fade did not complete.')
  assert(await js(`(() => {
    const trace = document.querySelector('.terminal-layout .trace-card').getBoundingClientRect()
    const menu = document.querySelector('.terminal-layout .activity-dock').getBoundingClientRect()
    const brand = document.querySelector('.brand-icon')
    return Math.abs(trace.width / menu.width - 2) < .1 && menu.left >= trace.right &&
      brand.complete && brand.naturalWidth > 0 && document.querySelector('.brand-wordmark').textContent.includes('Domain Intelligence')
  })()`), 'The console, side menu or title branding did not render as expected.')
  const centerEvents = await js('document.querySelector(".trace-card .event-list").textContent')
  await click('Logs')
  await waitFor(() => js('document.querySelector(".activity-side h2")?.textContent.includes("Collector logs") && !!document.querySelector(".activity-side-list button")'), 'Logs did not open on the side.')
  assert.equal(await js('document.querySelector(".trace-card .event-list").textContent'), centerEvents)
  await click('Metrics')
  await waitFor(() => js('document.querySelector(".activity-side h2")?.textContent.includes("DNS and HTTP metrics") && !!document.querySelector(".activity-side-list button")'), 'Metrics did not open on the side.')
  assert.equal(await js('document.querySelector(".trace-card .event-list").textContent'), centerEvents)
  await click('Toggle inspector')
  await js(`document.querySelector('.stages button').click()`)
  await waitFor(() => js('document.querySelector(".inspection h2")?.textContent === "DNS" && !!document.querySelector(".dns-answer")'), 'DNS did not open its inspector with visible answers.')
  await click('3D Timeline')
  await waitFor(() => js('document.querySelectorAll(".timeline-lanes .timeline-row").length >= 3'), '2D timeline did not display recorded stages.')
  await click('Toggle inspector')
  await js(`[...document.querySelectorAll('.timeline-row')].find(button => button.firstElementChild.textContent === 'DNS').click()`)
  await waitFor(() => js('document.querySelector(".inspection h2")?.textContent === "DNS"'), '2D timeline selection did not open the inspector.')
  await click('Show 3D timeline')
  await waitFor(() => js('document.querySelectorAll(".timeline-scene .device-labels span:not([hidden])").length >= 3'), '3D timeline did not render recorded stages.')
  await js(`[...document.querySelectorAll('.timeline-scene .topology-nodes button')].find(b => b.textContent === 'DNS').click()`)
  await waitFor(() => js('document.querySelector(".inspection")?.textContent.includes("duration ms")'), 'Timeline selection did not expose recorded timing.')
  await screenshot('timeline')
  await click('Focus timeline stage')
  await click('Replay timeline')
  await waitFor(() => js('Number(document.querySelector(".timeline-transport input").value) < Number(document.querySelector(".timeline-transport input").max)'), 'Replay did not reset the playhead.')
  await click('Close 3D Timeline')
  await click('Domains')
  await click('Relationships')
  assert(await js('!!document.querySelector(".relationships button")'))
  await js('document.querySelector(".relationships button").click()')
  assert(await js('!!document.querySelector(".inspection .evidence")'))
  await click('Events')
  await submit('b\u00fccher.de')
  await waitFor(() => js('!!document.querySelector(".event-list i.started")'), 'Cancellation run did not start.')
  await click('Cancel')
  const cancelled = await waitFor(async () => {
    const last = (await invoke('history')).at(0)
    return last?.status === 'cancelled' && last
  }, 'Cancellation did not persist.')
  assert.equal(cancelled.domain, 'xn--bcher-kva.de')
  const cancelledEvents = await invoke('events', JSON.stringify({ id: cancelled.id }))
  assert(cancelledEvents.some(event => event.stage !== 'Investigation' && event.status === 'cancelled'))
  for (const stage of new Set(cancelledEvents.filter(e => e.status === 'started').map(e => e.stage))) {
    assert(cancelledEvents.some(e => e.stage === stage && e.status !== 'started'), 'Stage remained running: ' + stage)
  }
  const missing = 'rscope-missing-' + Date.now() + '.iana.org'
  await submit(missing)
  const absent = await waitFor(async () => {
    const latest = (await invoke('history')).at(0)
    return latest?.domain === missing && latest.status !== 'running' && latest
  }, 'Nonexistent domain investigation did not settle.', 60_000)
  const absentEvents = await invoke('events', JSON.stringify({ id: absent.id }))
  const absentDns = absentEvents.find(e => e.stage === 'DNS' && e.status !== 'started')
  assert(absentDns?.data?.observations?.some(row => row.outcome === 'nxdomain'), 'Expected DNS NXDOMAIN evidence for the nonexistent hostname.')
  assert(!absentDns.data.observations.some(row => row.outcome === 'answered'), 'The nonexistent hostname had unexpected answers.')
  console.log('Verified IDN cancellation and DNS NXDOMAIN.')
  await click('History')
  await click('example.com')
  await click('View JSON')
  await waitFor(async () => (await invoke('preferences')).tabId?.includes('JSON'), 'Workspace preferences did not persist.')
  await stop(true)
  await start()
  assert.equal((await invoke('geo_dataset_status')).version, '1')
  await waitFor(() => js('document.querySelector(".json-view header span")?.textContent.match(/^[1-9]/)?.[0]'), 'Saved JSON tab did not restore.')
  assert((await invoke('history')).some(r => r.id === run.id && r.status === 'completed'))
  assert.deepEqual(await invoke('events', JSON.stringify({ id: run.id })), events)
  assert.deepEqual(await invoke('investigation_snapshot', JSON.stringify({ id: run.id })), unified)
  await click('History')
  await click('example.com')
  await waitFor(() => js('!!document.querySelector(".investigation .stages .completed")'), 'Stored investigation did not reopen.')
  await js(`document.querySelector('.tabs [aria-selected=true]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 160, clientY: 60 }))`)
  await click('Close other tabs')
  assert.equal(await js('document.querySelectorAll(".tabs [role=tab]").length'), 1)
  await click('Timeline')
  await waitFor(() => js('document.querySelector(".activity-side h2")?.textContent.includes("Investigation timeline")'), 'Timeline did not open on the side.')
  const eventCount = await js('document.querySelectorAll(".trace-card .event-list button").length')
  await click('Replay')
  await waitFor(() => js('document.querySelectorAll(".activity-side-list button").length > 0'), 'Stored replay did not advance in the side panel.')
  assert.equal(await js('document.querySelectorAll(".trace-card .event-list button").length'), eventCount)
  await js(`document.querySelector('.tabs [aria-selected=true]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 160, clientY: 60 }))`)
  await click('Close all tabs')
  assert.equal(await js('document.querySelectorAll(".tabs [role=tab]").length'), 1)
  assert.equal(await js('document.querySelector(".tabs [aria-selected=true]").textContent'), 'Investigation')
  assert.deepEqual(rendererErrors, [], 'Unexpected renderer errors.')
  console.log('RSCOPE Windows desktop smoke test passed.')
} finally {
  await stop()
  if (dirname(resolve(profile)) === resolve(tmpdir())) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }).catch(error => console.warn(error.message))
}
