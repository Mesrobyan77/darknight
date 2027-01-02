import { expect, test, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_PASSWORD, addDesignToCart, useEnglish } from './helpers'

/**
 * Presses every button on every page, and every button that appears after that, and follows every
 * link. A press must do something, may not break the page and may not open a browser dialog.
 *
 * Nothing is changed for real: requests that would save, delete or order are refused, which also
 * shows that a refusal is told to the person. What those buttons really do is in functions.spec.ts.
 */
test.describe.configure({ mode: 'parallel' })

const CONTROLS = 'button, summary, select, input[type=checkbox], input[type=radio], [role=tab], [role=switch], a[href]'
/** Not a change: a price question, or keeping the session alive. */
const HARMLESS = /\/api\/(auth\/refresh|cart\/quote)/

interface Control {
  n: number
  key: string
  link: boolean
  href: string | null
  /** In the header, the footer or the admin's menu: the same on every page. */
  shared: boolean
  /** On a product card or a table row. */
  card: boolean
  /** Pressing what is already chosen rightly does nothing. */
  chosen: boolean
}

const settle = async (page: Page) => {
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
  await page.waitForTimeout(150)
}

const controls = (page: Page): Promise<Control[]> =>
  page.evaluate((selector) => {
    const times: Record<string, number> = {}
    const front = [...document.querySelectorAll('[aria-modal=true]')].at(-1) // what lies behind an open window is out of reach on purpose
    return [...document.querySelectorAll<HTMLElement>(selector)].flatMap((el, n) => {
      const box = el.getBoundingClientRect()
      const seen = el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && box.width > 1 && box.height > 1
      if (!seen || (front && !front.contains(el)) || el.closest('[inert], [aria-hidden=true]') || (el as HTMLButtonElement).disabled) return []
      const name = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || (el as HTMLInputElement).name || '').trim().replace(/\s+/g, ' ').slice(0, 50)
      const base = [el.tagName.toLowerCase(), el.dataset.testid ?? '', name].join('|')
      times[base] = (times[base] ?? 0) + 1
      if (el.tagName !== 'A' && times[base] > 3) return [] // the same button on every card or row: three of them are enough
      const on = (a: string) => el.getAttribute(a) === 'true'
      return [{
        n,
        key: base + '#' + times[base],
        link: el.tagName === 'A',
        href: el.getAttribute('href'),
        shared: Boolean(el.closest('header, footer, .admin__rail')),
        card: Boolean(el.closest('article, tbody tr')),
        chosen: on('aria-pressed') || on('aria-selected') || on('aria-checked') || on('aria-current') || el.dataset.active === 'true' || (el as HTMLInputElement).type === 'radio' && (el as HTMLInputElement).checked,
      }]
    })
  }, CONTROLS)

class Clicker {
  problems: string[] = []
  links = new Set<string>()
  pressed = 0
  private done = new Set<string>()
  private cards = new Map<string, number>()
  private asked = 0
  private where = ''

  constructor(private page: Page) {}

  async start() {
    const { page } = this
    const say = (text: string) => this.problems.push(this.where + ' → ' + text)
    page.on('pageerror', (e) => say('page error: ' + e.message))
    page.on('dialog', (d) => {
      if (d.type() !== 'beforeunload') say('browser dialog: ' + d.message())
      void d.accept().catch(() => undefined)
    })
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) say('console: ' + m.text().slice(0, 200))
    })
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.headers()['x-refused'] && !r.url().includes('/auth/refresh')) say(r.status() + ' ' + r.url())
    })
    page.on('request', () => this.asked++)
    page.on('download', () => this.asked++)
    page.on('filechooser', () => this.asked++)
    page.on('popup', (p) => {
      this.asked++
      void p.close().catch(() => undefined)
    })
    await page.route('**/api/**', (route) => {
      const request = route.request()
      if (request.method() === 'GET' || HARMLESS.test(request.url())) return route.fallback()
      return route.fulfill({ status: 409, headers: { 'x-refused': '1' }, json: { error: { code: 'REFUSED', message: 'Refused by the click test.' } } })
    })
  }

  async open(path: string) {
    await this.page.goto(path)
    await settle(this.page)
  }

  /** Presses the control and says whether anything came of it. */
  private async press(control: Control): Promise<boolean> {
    const { page } = this
    // The element itself, not its number: a press may add buttons before it ("unsaved changes", a list that refreshed).
    const target = (await page.locator(CONTROLS).nth(control.n).elementHandle({ timeout: 4000 }).catch(() => null))!
    if (!target) return true // gone by itself meanwhile
    // The shirt on the home page changes its drawing by itself: what was not chosen when the page was read may be by now.
    const already = await target.getAttribute('aria-pressed').then((v) => v === 'true').catch(() => false)
    await page.evaluate(() => {
      const w = window as unknown as { changes: number; watcher?: MutationObserver }
      w.watcher?.disconnect()
      w.changes = 0
      w.watcher = new MutationObserver((list) => (w.changes += list.length))
      w.watcher.observe(document, { subtree: true, childList: true, attributes: true, characterData: true })
    })
    const [url, asked, scroll] = [page.url(), this.asked, await page.evaluate(() => scrollY)]
    const tag = control.key.split('|')[0]
    this.pressed++
    if (process.env.CLICKS_LOG) console.log(new Date().toISOString().slice(11, 19), this.where, '>', control.key) // to see where a long run is
    try {
      if (tag === 'select') {
        const other = await target.evaluate((el: HTMLSelectElement) => [...el.options].find((o) => !o.selected && !o.disabled)?.value)
        if (other === undefined) return true
        await target.selectOption(other, { timeout: 4000 })
        await page.waitForTimeout(280)
        await settle(page)
        return page.url() !== url || this.asked !== asked || (await target.inputValue().catch(() => other)) === other
      } else await target.click({ timeout: 4000 }).catch(() => target.click({ timeout: 15_000 })) // a second, longer try: a busy computer is not a dead button
    } catch (error) {
      this.problems.push(this.where + ' → cannot be pressed: ' + String(error).split('\n').filter((l) => /intercepts|not visible|outside|Timeout/.test(l)).slice(0, 2).join(' ').slice(0, 260))
      return true
    }
    await page.waitForTimeout(280)
    if (page.url() !== url || this.asked !== asked) {
      await settle(page)
      return true
    }
    if (already) return true
    return page.evaluate((was) => (window as unknown as { changes: number }).changes > 0 || scrollY !== was || document.activeElement?.tagName === 'INPUT', scroll).catch(() => true)
  }

  private async words() {
    const text = await this.page.evaluate(() => document.body.innerText).catch(() => '')
    const odd = text.match(/.{0,30}(\bundefined\b|\bNaN\b|\[object |Invalid Date).{0,30}/)
    if (odd) this.problems.push(this.where + ' → odd words on the page: ' + odd[0])
  }

  async crawl(path: string) {
    const { page } = this
    this.where = path
    await this.open(path)
    await this.words()
    const first = await controls(page)
    expect(first.length, path + ' has nothing to press').toBeGreaterThan(0)
    const base = new Set(first.map((c) => c.key))
    let clean = true
    for (const control of first) {
      if (!clean) await this.open(path)
      clean = true
      let now = (await controls(page)).find((c) => c.key === control.key)
      if (!now) {
        await this.open(path)
        now = (await controls(page)).find((c) => c.key === control.key)
      }
      if (!now || this.skip(now)) continue
      clean = false
      this.where = path + ' [' + control.key + ']'
      const answered = await this.press(now)
      if (!answered && !now.chosen) this.problems.push(this.where + ' → nothing happens')
      if (new URL(page.url()).pathname !== path.split('?')[0]) continue
      await this.words()

      // What the press brought up: a dialog, a menu, another tab.
      const after = await controls(page)
      const fresh = after.filter((c) => !base.has(c.key))
      // Still the same page with the same buttons: no need to start afresh for the next one.
      clean = fresh.length === 0 && after.length === first.length
      for (const inner of fresh) {
        if (this.skip(inner)) continue
        await this.open(path)
        const again = (await controls(page)).find((c) => c.key === control.key)
        if (!again) break
        await this.press(again)
        const child = (await controls(page)).find((c) => c.key === inner.key)
        if (!child) continue
        this.where = path + ' [' + control.key + '] [' + inner.key + ']'
        if (!(await this.press(child)) && !child.chosen) this.problems.push(this.where + ' → nothing happens')
        await this.words()
      }
    }
  }

  /** Links are gathered and followed once each; a button that is on every page is pressed once. */
  private skip(control: Control) {
    if (control.link) {
      if (control.href) this.links.add(control.href)
      return true
    }
    const path = new URL(this.page.url()).pathname
    const id = (control.shared ? '' : path) + control.key
    if (this.done.has(id)) return true
    this.done.add(id)
    if (!control.card) return false
    // Every filter brings other products; the buttons on their cards are the same ones.
    const times = (this.cards.get(path) ?? 0) + 1
    this.cards.set(path, times)
    return times > 12
  }

  async follow() {
    const { page } = this
    const seen = new Set<string>()
    for (const href of this.links) {
      this.where = 'link ' + href
      if (/^(https?:|tel:|mailto:)/.test(href) && !href.startsWith(new URL(page.url()).origin)) {
        if (/^tel:\+?\d{6,}$|^mailto:\S+@\S+\.\S+$/.test(href)) continue
        if (!/^https:\/\/[\w.-]+\.\w+/.test(href)) this.problems.push(this.where + ' → a broken address')
        continue
      }
      const path = href.split('#')[0]
      if (!path || seen.has(path)) continue
      seen.add(path)
      await this.open(path)
      if (await page.locator('.notfound').count()) this.problems.push(this.where + ' → page not found')
      await this.words()
    }
    return seen.size
  }
}

const run = async (page: Page, paths: string[], locale: 'en' | 'hy') => {
  await page.addInitScript((l) => {
    if (self === top && location.protocol.startsWith('http')) localStorage.setItem('dn.locale', l) // the footer's map has no such storage while it does not load
  }, locale)
  const clicker = new Clicker(page)
  await clicker.start()
  for (const path of paths) await clicker.crawl(path)
  const links = await clicker.follow()
  console.log('  ' + test.info().title + ': ' + clicker.pressed + ' presses, ' + links + ' links')
  expect([...new Set(clicker.problems)]).toEqual([])
}

const SHOP = ['/', '/shop', '/product/apex-t-shirt', '/collections', '/story', '/p/how-to-order']
const REST = ['/cart', '/checkout', '/track', '/login', '/register', '/no-such-page']

test.use({ actionTimeout: 15_000 }) // never wait for ever for something the page has taken away
test.beforeEach(() => test.setTimeout(20 * 60_000))

test('visitor: home and the list', ({ page }) => run(page, SHOP.slice(0, 2), 'en'))
test('visitor: a product and the other pages', ({ page }) => run(page, SHOP.slice(2), 'en'))
test('visitor: the bag, tracking and signing in', ({ page }) => run(page, REST, 'en'))
test('visitor: the studio', ({ page }) => run(page, ['/studio', '/studio/apex-t-shirt'], 'en'))

test.describe('on a phone, in Armenian', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('phone: home', ({ page }) => run(page, ['/'], 'hy'))
  test('phone: the list and the collections', ({ page }) => run(page, ['/shop', '/collections'], 'hy'))
  test('phone: a product, texts, the bag and signing in', ({ page }) => run(page, ['/product/apex-t-shirt', '/story', '/p/how-to-order', ...REST], 'hy'))
  test('phone: the studio', ({ page }) => run(page, ['/studio', '/studio/apex-t-shirt'], 'hy'))
})

/** A new customer with one order, one saved design and something in the bag. Gives the order's id. */
const prepareCustomer = async (page: Page) => {
  await useEnglish(page)
  const made = await page.request.post('/api/auth/register', {
    data: { email: 'clicks-' + Date.now() + Math.floor(Math.random() * 1000) + '@example.com', password: 'Testing2026a', firstName: 'Test', lastName: 'Customer', phone: '077123456' },
  })
  expect(made.ok(), await made.text()).toBe(true)
  const headers = { authorization: 'Bearer ' + (await made.json()).accessToken }
  const design = async (save: boolean) => {
    await page.goto('/studio/apex-t-shirt')
    await page.getByRole('tab', { name: 'TEXT' }).click()
    await page.locator('.studio textarea').first().fill('Click')
    await page.getByRole('button', { name: 'Add text' }).click()
    await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
    if (save) {
      await page.getByRole('button', { name: 'Save', exact: true }).first().click()
      await expect(page.getByText(/saved/i).first()).toBeVisible()
    }
    await addDesignToCart(page)
  }
  await design(true)
  const order = await page.request.post('/api/orders', {
    headers,
    data: {
      customer: { firstName: 'Test', lastName: 'Customer', phone: '077123456' },
      delivery: { method: 'YEREVAN', city: 'Yerevan', street: 'Abovyan', building: '1' },
      paymentProvider: 'CASH',
    },
  })
  expect(order.status(), await order.text()).toBe(201)
  await design(false)
  const mine = await (await page.request.get('/api/orders', { headers })).json()
  return (mine.items ?? mine.orders)[0].id as string
}
const asCustomer = async (page: Page, locale: 'en' | 'hy') => {
  await page.setViewportSize({ width: 1440, height: 900 }) // the preparation uses the wide studio; the page that is tested keeps its own size
  const id = await prepareCustomer(page)
  const fresh = await page.context().newPage()
  await run(fresh, ['/cart', '/checkout', '/account', '/account/orders', '/account/orders/' + id, '/account/designs', '/account/profile'], locale)
}
test('customer: a full bag, checkout and the account', ({ page }) => asCustomer(page, 'en'))
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('phone customer: a full bag, checkout and the account', ({ page }) => asCustomer(page, 'hy'))
})

const ADMIN: Record<string, string[]> = {
  'orders and production': ['/admin', '/admin/orders', '/admin/production', '/admin/designs', '/admin/customers', '/admin/analytics'],
  'products and stock': ['/admin/products', '/admin/products/new', '/admin/categories', '/admin/inventory'],
  'content, settings and staff': ['/admin/content', '/admin/settings', '/admin/users'],
}
for (const [name, paths] of Object.entries(ADMIN)) {
  test('admin: ' + name, async ({ page }) => {
    const login = await page.request.post('/api/auth/admin/login', { data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
    expect(login.ok(), 'admin sign-in').toBe(true)
    const headers = { authorization: 'Bearer ' + (await login.json()).accessToken }
    // One real order, one job and one product, opened by their own addresses.
    const one = async (list: string) => (await (await page.request.get('/api/admin/' + list, { headers })).json()).items?.[0]?.id as string | undefined
    const details = name.startsWith('orders') ? ['orders', 'production'] : name.startsWith('products') ? ['products'] : []
    for (const list of details) {
      const id = await one(list)
      if (id) paths.push('/admin/' + list + '/' + id)
    }
    await run(page, paths, 'en')
  })
}
