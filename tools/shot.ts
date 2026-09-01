import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Screenshot helper driven through the Chrome DevTools Protocol.
 *
 * Unlike the `--screenshot` flag this can wait for the network to settle, scroll to a
 * selector, emulate a mobile viewport and capture the full scroll height, which is what
 * makes it useful for checking long editorial pages and the studio.
 *
 * Usage:
 *   node tools/shot.mjs <url> <out.png> [--w 1440] [--h 900] [--full]
 *                       [--scroll "#selector"] [--wait 1200] [--dpr 1] [--mobile]
 */

const args = process.argv.slice(2)
const url = args[0]
const out = args[1]

if (!url || !out) {
  console.error('Usage: node tools/shot.mjs <url> <out.png> [--w N] [--h N] [--full] [--scroll SEL] [--wait MS] [--mobile]')
  process.exit(1)
}

const flag = (name: string, fallback: string | number | null): string | null => {
  const i = args.indexOf('--' + name)
  return i === -1 ? (fallback === null ? null : String(fallback)) : args[i + 1]
}
const has = (name: string): boolean => args.includes('--' + name)

const width = Number(flag('w', 1440))
const height = Number(flag('h', 900))
const dpr = Number(flag('dpr', 1))
const settleMs = Number(flag('wait', 900))
const scrollTo: string | null = flag('scroll', null)
const fullPage = has('full')
const mobile = has('mobile')

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
]
const browser = BROWSERS.find((p) => fs.existsSync(p))
if (!browser) {
  console.error('No Chromium-based browser found.')
  process.exit(1)
}

const port = 9000 + Math.floor(Math.random() * 900)
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dn-shot-'))

const child = spawn(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Polls the DevTools endpoint until the browser is ready to accept commands. */
async function waitForDevTools() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + port + '/json/version')
      if (res.ok) return await res.json()
    } catch {
      /* Not listening yet. */
    }
    await sleep(150)
  }
  throw new Error('DevTools endpoint never became ready')
}

interface CdpMessage {
  id?: number
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { message: string }
}

type Listener = (params: Record<string, unknown>) => void

/** Minimal CDP client over the WebSocket that ships with Node. */
class Cdp {
  private readonly socket: WebSocket
  private id = 0
  private readonly pending = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>()
  private readonly listeners = new Map<string, Listener[]>()

  constructor(socket: WebSocket) {
    this.socket = socket

    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as CdpMessage
      if (message.id !== undefined) {
        const entry = this.pending.get(message.id)
        if (!entry) return
        this.pending.delete(message.id)
        if (message.error) entry.reject(new Error(message.error.message))
        else entry.resolve(message.result ?? {})
        return
      }
      if (message.method) this.listeners.get(message.method)?.forEach((fn) => fn(message.params ?? {}))
    })
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = ++this.id
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method: string, fn: Listener): void {
    if (!this.listeners.has(method)) this.listeners.set(method, [])
    this.listeners.get(method)!.push(fn)
  }

  once(method: string): Promise<Record<string, unknown>> {
    return new Promise<Record<string, unknown>>((resolve) => {
      const handler: Listener = (params) => {
        const list = this.listeners.get(method) ?? []
        this.listeners.set(
          method,
          list.filter((fn) => fn !== handler),
        )
        resolve(params)
      }
      this.on(method, handler)
    })
  }
}

async function main() {
  await waitForDevTools()

  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json()
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })

  const cdp = new Cdp(socket)

  await cdp.send('Page.enable')
  await cdp.send('Network.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height,
  })
  if (mobile) {
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  }

  // Track in-flight requests so we can wait for the page to actually settle.
  let inFlight = 0
  cdp.on('Network.requestWillBeSent', () => (inFlight += 1))
  cdp.on('Network.loadingFinished', () => (inFlight = Math.max(0, inFlight - 1)))
  cdp.on('Network.loadingFailed', () => (inFlight = Math.max(0, inFlight - 1)))

  const loaded = cdp.once('Page.loadEventFired')
  await cdp.send('Page.navigate', { url })
  await Promise.race([loaded, sleep(20_000)])

  /**
   * Optional setup step, run in the page before capture.
   *
   * Used to sign in through the real API so authenticated screens can be captured the way
   * a signed-in person actually sees them, rather than mocked.
   */
  const setup = flag('eval', null)
  if (setup) {
    await cdp.send('Runtime.evaluate', { expression: setup, awaitPromise: true })
    const reloaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.navigate', { url })
    await Promise.race([reloaded, sleep(20_000)])
    for (let i = 0; i < 50 && inFlight > 0; i++) await sleep(100)
    await sleep(settleMs)
  }

  for (let i = 0; i < 50 && inFlight > 0; i++) await sleep(100)
  await sleep(settleMs)

  // Scroll-triggered reveals only fire for elements that actually enter the viewport, so
  // a full-page capture has to walk the page first or everything below the fold stays at
  // its initial hidden state.
  if (has('prescroll') || fullPage) {
    await cdp.send('Runtime.evaluate', {
      awaitPromise: true,
      expression: `(async () => {
        document.documentElement.style.scrollBehavior = 'auto'
        const step = Math.round(window.innerHeight * 0.8)
        const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 90)))
        for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
          window.scrollTo(0, y)
          await frame()
        }
        window.scrollTo(0, 0)
        await frame()
      })()`,
    })
    await sleep(700)
  }

  if (scrollTo) {
    await cdp.send('Runtime.evaluate', {
      expression:
        'document.documentElement.style.scrollBehavior="auto";' +
        'const el=document.querySelector(' + JSON.stringify(scrollTo) + ');' +
        'if(el){el.scrollIntoView({behavior:"instant",block:"start"})}',
    })
    await sleep(500)
  }

  const params: Record<string, unknown> = { format: 'png' }

  if (fullPage) {
    const evaluated = await cdp.send('Runtime.evaluate', {
      expression: 'document.documentElement.scrollHeight',
      returnByValue: true,
    })
    const measured = (evaluated.result as { value?: number } | undefined)?.value ?? height
    // Cap the capture: a runaway page should not try to allocate an enormous bitmap.
    const scrollHeight = Math.min(Math.max(measured, height), 16000)

    params.captureBeyondViewport = true
    params.clip = { x: 0, y: 0, width, height: scrollHeight, scale: 1 }
  }

  const shot = await cdp.send('Page.captureScreenshot', params)
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
  fs.writeFileSync(path.resolve(out), Buffer.from(String(shot.data), 'base64'))

  const size = fs.statSync(path.resolve(out)).size
  console.log(
    'wrote ' + out + ' (' + Math.round(size / 1024) + ' KB) ' + width + 'x' + (fullPage ? 'full' : height) +
      (mobile ? ' mobile' : '') + (scrollTo ? ' @' + scrollTo : ''),
  )

  socket.close()
}

main()
  .catch((err) => {
    console.error('screenshot failed:', err.message)
    process.exitCode = 1
  })
  .finally(() => {
    child.kill()
    // The browser may still hold the profile directory briefly; a leftover temp folder is
    // never a reason to fail the run.
    setTimeout(() => {
      try {
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
      } catch {
        /* The OS will reclaim it. */
      }
      process.exit(process.exitCode ?? 0)
    }, 400)
  })
