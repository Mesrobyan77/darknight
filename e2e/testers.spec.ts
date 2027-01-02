import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

import { adminLogin, useEnglish } from './helpers'

/* What the AI testers of January 2027 stumbled over, so that it does not come back. */

const STUDIO = '/studio/monument-oversized-tee'
const write = async (page: Page, words: string) => {
  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.locator('#text-input').fill(words)
  await page.getByRole('button', { name: /add text/i }).first().click()
}
/** The sides the last draft would be charged for. */
const draft = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('hagnem.draft.monument-oversized-tee') ?? 'null') as null | { objects: Record<'FRONT' | 'BACK', Array<Record<string, number | string>>>; printConfiguration: { front: boolean; back: boolean } })
/** How much of the flat view is covered with art. */
const ink = (page: Page) =>
  page.locator('canvas.lower-canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 3; i < d.length; i += 4) if (d[i] > 127) n++
    return (100 * n) / (d.length / 4)
  })

test.beforeEach(async ({ page }) => useEnglish(page))

test('an open drawing stays open and takes the colour it is given', async ({ page }) => {
  await page.goto(STUDIO)
  await page.getByRole('tab', { name: 'GRAPHICS' }).click()
  await page.getByRole('button', { name: 'Grid', exact: true }).click()
  await expect.poll(() => ink(page)).toBeGreaterThan(0.05)
  // A filled square of this size would cover more than three times as much.
  expect(await ink(page)).toBeLessThan(1)
  await page.getByRole('button', { name: 'Orange' }).first().click()
  const orange = () =>
    page.locator('canvas.lower-canvas').evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 120 && d[i + 2] < 90 && d[i + 3] > 200) return true
      return false
    })
  await expect.poll(orange).toBe(true)
})

test('a new piece looks for a place that nothing covers, even in part', async ({ page }) => {
  await page.goto(STUDIO + '?art=heart&text=LOVE')
  await expect.poll(async () => (await draft(page))?.objects.FRONT.length).toBe(2)
  await write(page, 'ALWAYS')
  await expect.poll(async () => (await draft(page))!.objects.FRONT.length).toBe(3)
  const front = (await draft(page))!.objects.FRONT.map((o) => ({ top: Number(o.y), bottom: Number(o.y) + Number(o.height) * Number(o.scaleY) }))
  const fresh = front.at(-1)!
  for (const old of front.slice(0, -1)) expect(fresh.top >= old.bottom || fresh.bottom <= old.top).toBe(true)
})

test('an empty side cannot be paid for, and a second piece does not hide the first', async ({ page }) => {
  await page.goto(STUDIO)
  await write(page, 'ONE')
  await page.getByRole('button', { name: /^Back \+/ }).first().click()
  await expect(page.getByText('The back is still empty', { exact: false })).toBeVisible()
  expect((await draft(page))!.printConfiguration).toEqual({ front: true, back: false })

  await page.locator('.side-switch').getByRole('button', { name: 'Front' }).click()
  await write(page, 'TWO')
  await expect.poll(async () => (await draft(page))!.objects.FRONT.length).toBe(2)
  const [one, two] = (await draft(page))!.objects.FRONT
  expect(Number(two.y)).toBeGreaterThanOrEqual(Number(one.y) + Number(one.height))

  // Everything taken off: nothing of the old sides is left in the price.
  await page.keyboard.press('Delete')
  await expect.poll(async () => (await draft(page))!.objects.FRONT.length).toBe(1)
})

test('one step back undoes an arrow press, not the piece', async ({ page }) => {
  await page.goto(STUDIO)
  await write(page, 'MOVE')
  await expect.poll(async () => (await draft(page))?.objects.FRONT.length).toBe(1)
  const at = Number((await draft(page))!.objects.FRONT[0].x)
  await page.locator('.stage').click({ position: { x: 5, y: 5 }, trial: true })
  await page.locator('body').press('Shift+ArrowRight')
  await expect.poll(async () => Number((await draft(page))!.objects.FRONT[0].x)).toBe(at + 20)
  await page.locator('body').press('ControlOrMeta+z')
  await expect.poll(async () => Number((await draft(page))!.objects.FRONT[0]?.x)).toBe(at)
  await page.locator('body').press('ControlOrMeta+y')
  await expect.poll(async () => Number((await draft(page))!.objects.FRONT[0]?.x)).toBe(at + 20)
})

test('a file that is no picture says so on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(STUDIO)
  await page.locator('.dock').getByRole('button', { name: 'Upload' }).click()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.sheet .dropzone label').click()])
  await chooser.setFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture at all') })
  await expect(page.locator('.sheet [role=alert]')).toBeVisible()
})

test('a refusal is seen, names the side and lets go after a change', async ({ page }) => {
  await page.goto(STUDIO)
  await write(page, 'REFUSED')
  // The server finds something the browser did not.
  await page.route('**/api/cart/items', (route) =>
    route.fulfill({ status: 422, json: { error: { code: 'DESIGN_INVALID', message: 'No.', details: { issues: [{ severity: 'ERROR', code: 'X', side: 'FRONT', message: 'Something is wrong here.', messageHy: 'Ինչ-որ բան այն չէ։' }] } } } }),
  )
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  await page.getByTestId('review-dialog').locator('.filters__size:enabled').first().click()
  await page.getByTestId('review-confirm').click()
  await expect(page.locator('.studio__issues')).toContainText(/front\. Something is wrong here/i)
  await expect(page.getByTestId('review-dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /ADD TO CART/i }).first()).toBeDisabled()
  await write(page, 'MORE')
  await expect(page.getByRole('button', { name: /ADD TO CART/i }).first()).toBeEnabled()
})

test('two quick presses order once, and editing one size leaves the other alone', async ({ page }) => {
  await page.goto(STUDIO)
  await write(page, 'TEAM')
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  const dialog = page.getByTestId('review-dialog')
  await dialog.getByTestId('several-sizes').click()
  const plus = dialog.getByTestId('size-counts').getByRole('button', { name: /\+$/ })
  await plus.nth(0).click()
  await plus.nth(0).click()
  await plus.nth(1).click()
  await dialog.getByTestId('review-confirm').evaluate((b: HTMLButtonElement) => {
    b.click()
    b.click()
  })
  await expect(page).toHaveURL(/\/cart$/)
  const bag = async () => (await (await page.request.get('/api/cart')).json()).items as Array<{ designId: string; quantity: number; size: string }>
  await expect.poll(async () => (await bag()).map((line) => line.quantity).sort()).toEqual([1, 2])
  expect(new Set((await bag()).map((line) => line.designId)).size).toBe(1)

  // The line of two: it comes back as two, and only it is changed.
  const two = page.locator('.cart-line').filter({ has: page.locator('.qty span', { hasText: /^2$/ }) })
  await two.getByRole('link', { name: 'Edit' }).click()
  await expect(page).toHaveURL(/quantity=2/)
  await write(page, 'NEW')
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  await page.getByTestId('review-confirm').click()
  await page.getByRole('button', { name: 'Only on this one' }).click()
  await expect(page).toHaveURL(/\/cart$/)
  await expect.poll(async () => (await bag()).map((line) => line.quantity).sort()).toEqual([1, 2])
  expect(new Set((await bag()).map((line) => line.designId)).size).toBe(2)
})

test('the design for the back opens on the back', async ({ page }) => {
  await page.goto(STUDIO + '?template=nran-back')
  await expect(page.locator('.side-switch').getByRole('button', { name: 'Back' })).toHaveAttribute('data-has-art', 'true')
  await expect(page.locator('.side-switch').getByRole('button', { name: 'Front' })).toHaveAttribute('data-has-art', 'false')
})

test('the checkout keeps what was typed while the bag is looked at', async ({ page }) => {
  const shop = await (await page.request.get('/api/products?limit=12')).json()
  const product = shop.items.find((p: { colors: Array<{ sizes: Array<{ inStock: boolean }> }> }) => p.colors[0]?.sizes.some((s) => s.inStock))
  await page.goto('/product/' + product.slug)
  await page.locator('.pdp__size:enabled').first().click()
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  await expect(page.getByText('Added to cart').first()).toBeVisible()
  await page.goto('/checkout')
  await page.getByLabel(/first name/i).fill('Typed')
  await page.getByRole('link', { name: /cart/i }).filter({ hasText: /cart/i }).first().click()
  await expect(page).toHaveURL(/\/cart$/)
  await page.goBack()
  await expect(page.getByLabel(/first name/i)).toHaveValue('Typed')
})

test('the admin refuses a price of nothing, and cancelled orders leave production', async ({ page }) => {
  await adminLogin(page)
  const token = await page.evaluate(async () => (await (await fetch('/api/auth/refresh', { method: 'POST' })).json()).accessToken as string)
  const call = (method: string, url: string, data?: unknown) => page.request.fetch('/api' + url, { method, data, headers: { authorization: 'Bearer ' + token } })
  const product = (await (await page.request.get('/api/products/monument-oversized-tee')).json()).product
  expect((await call('PUT', '/admin/products/' + product.id, { basePrice: 0 })).status()).toBe(422)

  // One printed piece ordered, seen in production, cancelled, gone from it.
  const size = product.colors[0].sizes.find((s: { inStock: boolean }) => s.inStock)
  const guest = await page.context().browser()!.newContext()
  const shop = guest.request
  const area = product.customization.printAreas.FRONT
  const text = { id: 'a1', type: 'text', text: 'GONE', fontFamily: 'Noto Sans Armenian', fontSize: 300, fontWeight: '700', fill: '#000000', textAlign: 'center', letterSpacing: 0, lineHeight: 1.1, x: area.widthPx / 2 - 500, y: area.heightPx / 2 - 200, width: 1000, height: 400, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, zIndex: 0 }
  const base = new URL(page.url()).origin
  const made = await (await shop.post(base + '/api/designs', { data: { name: 'Gone', productId: product.id, variantId: size.variantId, canvas: { front: { width: area.widthPx, height: area.heightPx, objects: [text] }, back: { width: area.widthPx, height: area.heightPx, objects: [] } }, printConfiguration: { front: true, back: false } } })).json()
  expect(made.design?.id, JSON.stringify(made)).toBeTruthy()
  await shop.post(base + '/api/cart/items', { data: { productId: product.id, variantId: size.variantId, designId: made.design.id, quantity: 1, printConfiguration: { front: true, back: false }, premiumPrint: false } })
  const order = (await (await shop.post(base + '/api/orders', { data: { customer: { firstName: 'Gone', lastName: 'Order', phone: '077123456' }, delivery: { method: 'PICKUP' }, paymentProvider: 'CASH' } })).json()).order
  await guest.close()
  const inProduction = async () => JSON.stringify(await (await call('GET', '/admin/production?limit=100')).json()).includes(order.orderNumber)
  const id = (await (await call('GET', '/admin/orders?search=' + order.orderNumber)).json()).items[0].id
  const seen = await inProduction()
  expect((await call('PATCH', '/admin/orders/' + id + '/status', { status: 'CANCELLED' })).ok()).toBe(true)
  expect(await inProduction()).toBe(false)
  expect(seen).toBe(true)
  // The phone as people write it.
  for (const way of ['077 12 34 56', '+374 77 123456', '077-123-456']) {
    const found = await (await call('GET', '/admin/orders?limit=50&search=' + encodeURIComponent(way))).json()
    expect(found.items.some((o: { orderNumber: string }) => o.orderNumber === order.orderNumber), way).toBe(true)
  }
})

test('words in the colour of the garment are warned about', async ({ page }) => {
  await page.goto('/studio/apex-t-shirt')
  await write(page, 'SHADOW')
  await expect(page.getByTestId('hard-to-see')).toHaveCount(0)
  const white = await page.evaluate(() => getComputedStyle(document.querySelector('.options .swatch[aria-pressed=true], .options__row .swatch')!).backgroundColor)
  const [r] = white.match(/\d+/g)!.map(Number)
  await page.getByRole('button', { name: r > 127 ? 'White' : 'Black', exact: true }).first().click()
  await expect(page.getByTestId('hard-to-see')).toBeVisible()
})

test('a picture that runs round the sleeve is seen from behind in 3D', async ({ page }) => {
  await page.goto(STUDIO)
  const art = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#e01020' } }).png().toBuffer()
  await page.getByRole('tab', { name: 'UPLOAD' }).click()
  await page.getByTestId('artwork-input').first().setInputFiles({ name: 'red.png', mimeType: 'image/png', buffer: art })
  await page.getByTestId('place-LEFT_SLEEVE').click()
  await page.getByTestId('size-cm').getByLabel('Width').fill('26')
  await page.getByTestId('size-cm').getByLabel('Width').press('Enter')
  await page.getByTestId('mode-3d').click()
  await expect(page.getByTestId('three')).toHaveAttribute('data-ready', 'true')
  await page.getByTestId('view-back').click()
  const red = () =>
    page.locator('.three__stage canvas').evaluate((c: HTMLCanvasElement) => {
      const copy = document.createElement('canvas')
      copy.width = c.width
      copy.height = c.height
      const k = copy.getContext('2d')!
      k.drawImage(c, 0, 0)
      const d = k.getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] > 130 && d[i + 1] < 80 && d[i + 2] < 90) n++
      return n
    })
  await expect.poll(red).toBeGreaterThan(300)
})

test('site texts: nothing typed is lost, a refusal says what is wrong, two pages cannot share an address', async ({ page }) => {
  await adminLogin(page)
  await page.goto('/admin/content')
  const title = page.getByLabel('Title (EN)', { exact: true }).first()
  const before = await title.inputValue()
  await title.fill('Not saved yet')
  await expect(page.getByTestId('content-unsaved')).toBeVisible()
  await page.locator('.admin__rail a[href="/admin/orders"]').click()
  await expect(page).toHaveURL(/admin\/orders/)
  await page.goBack()
  await expect(page.getByLabel('Title (EN)', { exact: true }).first()).toHaveValue('Not saved yet')
  await page.getByTestId('content-discard').click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Title (EN)', { exact: true }).first()).toHaveValue(before)
  await expect(page.getByTestId('content-unsaved')).toHaveCount(0)

  // A second page with the address of the first is refused, and nothing is stored.
  const pages = page.locator('[data-testid^="page-"]:not([data-testid="page-add"])')
  const taken = await pages.first().getByLabel(/Slug/).inputValue()
  await page.getByTestId('page-add').click()
  await pages.last().getByLabel(/Slug/).fill(taken)
  await page.getByTestId('content-save').click()
  await expect(page.getByText(/Another page already has this address/)).toBeVisible()
  await pages.last().getByRole('button', { name: 'REMOVE' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByTestId('content-unsaved')).toHaveCount(0)
})

test('a menu with more words than fit waits behind the menu button', async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 })
  await page.route('**/api/settings/content', async (route) => {
    const body = await (await route.fetch()).json()
    for (let i = 0; i < 4; i++) body.content.menu.push({ label: { hy: 'Երկար անունով բաժին ' + i, en: 'A section with a long name ' + i }, link: '/shop?x=' + i, show: true })
    await route.fulfill({ json: body })
  })
  await page.goto('/')
  await expect(page.locator('.header__menu-btn')).toBeVisible()
  const right = await page.locator('.header__actions').evaluate((el) => el.getBoundingClientRect().right)
  expect(right).toBeLessThanOrEqual(1300)
  await page.locator('.header__menu-btn').click()
  await expect(page.getByRole('link', { name: 'A section with a long name 3' }).last()).toBeVisible()
})

test('a note that is too long is marked, and the chosen region survives a look at another way of delivery', async ({ page }) => {
  await page.goto('/product/monument-oversized-tee')
  await page.locator('.pdp__size:enabled').first().click()
  await page.getByRole('button', { name: /buy now/i }).click()
  await expect(page).toHaveURL(/\/checkout$/)
  await page.locator('.option-card').nth(1).click()
  await page.getByLabel(/region/i).selectOption('Շիրակ')
  await page.getByLabel(/^city/i).fill('Գյումրի')
  await page.locator('.option-card').nth(0).click()
  await expect(page.getByLabel(/^city/i)).toHaveValue('Yerevan')
  await page.locator('.option-card').nth(1).click()
  await expect(page.getByLabel(/region/i)).toHaveValue('Շիրակ')
  await expect(page.getByLabel(/^city/i)).toHaveValue('Գյումրի')
  await page.getByLabel(/order note/i).fill('x'.repeat(1001))
  await expect(page.getByText(/1000 characters fit/)).toBeVisible()
})

test('a plain garment keeps its colour in the bag', async ({ page }) => {
  const list = (await (await page.request.get('/api/products?limit=48')).json()).items as Array<{ slug: string }>
  for (const { slug } of list) {
    const product = (await (await page.request.get('/api/products/' + slug)).json()).product
    const colours = product.colors.filter((c: { mockups?: { FRONT?: string }; sizes: Array<{ inStock: boolean }> }) => c.mockups?.FRONT && c.sizes.some((s) => s.inStock))
    if (colours.length < 2) continue
    for (const colour of colours.slice(0, 3)) {
      const size = colour.sizes.find((s: { inStock: boolean }) => s.inStock)
      await page.request.post('/api/cart/items', { data: { productId: product.id, variantId: size.variantId, quantity: 1, printConfiguration: { front: false, back: false } } })
    }
    const { items } = await (await page.request.get('/api/cart')).json()
    expect(items.length).toBeGreaterThan(1)
    for (const line of items) expect(line.image, line.color).toBe(colours.find((c: { color: string }) => c.color === line.color).mockups.FRONT)
    return
  }
  test.skip(true, 'no garment with two photographed colours is on sale here')
})

test('a parcel that came back can be closed, and an order for pickup is never "sent"', async ({ page }) => {
  await adminLogin(page)
  const token = await page.evaluate(async () => (await (await fetch('/api/auth/refresh', { method: 'POST' })).json()).accessToken as string)
  const product = (await (await page.request.get('/api/products/monument-oversized-tee')).json()).product
  const size = product.colors.flatMap((c: { sizes: Array<{ inStock: boolean; variantId: string }> }) => c.sizes).find((s: { inStock: boolean }) => s.inStock)
  const order = async (delivery: object) => {
    await page.request.post('/api/cart/items', { data: { productId: product.id, variantId: size.variantId, quantity: 1, printConfiguration: { front: false, back: false } } })
    const made = await (await page.request.post('/api/orders', { data: { customer: { firstName: 'Back', lastName: 'Again', phone: '077123456' }, delivery, paymentProvider: 'CASH' } })).json()
    expect(made.order?.orderNumber, JSON.stringify(made)).toBeTruthy()
    const found = (await (await page.request.get('/api/admin/orders?search=' + made.order.orderNumber, { headers: { authorization: 'Bearer ' + token } })).json()).items[0]
    return { id: found.id as string, tracking: made.order.trackingToken as string }
  }
  const to = async (id: string, ...statuses: string[]) => {
    for (const status of statuses) expect((await page.request.patch('/api/admin/orders/' + id + '/status', { data: { status }, headers: { authorization: 'Bearer ' + token } })).ok(), status).toBe(true)
  }

  const sent = await order({ method: 'YEREVAN', region: 'Երևան', city: 'Երևան', street: 'Test', building: '1' })
  await to(sent.id, 'CONFIRMED', 'IN_PRODUCTION', 'PRINTING', 'QUALITY_CHECK', 'READY', 'SHIPPED')
  await page.goto('/admin/orders/' + sent.id)
  await page.getByRole('button', { name: 'Came back' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Yes, it came back' }).click()
  await expect(page.getByText('The parcel came back')).toBeVisible()

  const fetched = await order({ method: 'PICKUP' })
  await to(fetched.id, 'CONFIRMED', 'IN_PRODUCTION', 'PRINTING', 'QUALITY_CHECK', 'READY')
  await page.goto('/admin/orders/' + fetched.id)
  await expect(page.getByRole('button', { name: 'Shipped' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Picked up' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Yes, received' }).click()
  await expect(page.locator('.status').first()).toHaveText('Delivered')
  const { steps } = await (await page.request.get('/api/track/' + fetched.tracking)).json()
  expect(steps.map((s: { label: string }) => s.label)).not.toContain('Shipped')
  expect(steps.at(-1).current).toBe(true)
})

test('signing up with a weak password says what is missing', async ({ page }) => {
  await page.goto('/register')
  await page.getByLabel(/first name/i).fill('Weak')
  await page.getByLabel(/last name/i).fill('Word')
  await page.getByLabel(/email/i).first().fill('weak@example.com')
  await page.locator('input[type=password]').fill('abcdefgh')
  await page.locator('form.auth button[type=submit]').click()
  await expect(page.getByRole('alert')).toContainText('with a letter and a number')
})

test('a form says in the language of the page what it refuses', async ({ page }) => {
  await adminLogin(page)
  await page.goto('/admin/products/new')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('button', { name: 'Save' }).first().click()
  await expect(page.locator('.toast').filter({ hasText: '«Name (EN)». This field is needed.' })).toBeVisible()
})

test('the product page says what the plain garment costs, and the bag agrees', async ({ page }) => {
  await page.goto('/product/monument-oversized-tee')
  await page.locator('.pdp__size:enabled').first().click()
  await page.getByRole('button', { name: 'Increase' }).click()
  const plain = page.getByTestId('plain-price')
  await expect(plain).toContainText('× 2')
  const said = Number((await plain.locator('strong').innerText()).replace(/\D/g, ''))
  await page.getByRole('button', { name: 'Add to cart' }).first().click()
  await expect.poll(async () => (await (await page.request.get('/api/cart')).json()).items.length).toBe(1)
  const { items } = await (await page.request.get('/api/cart')).json()
  expect(items[0].lineTotal).toBe(said)
})

test('words of a page appear the way they were typed: a list right after a sentence, a line under a line', async ({ page }) => {
  await page.route('**/api/settings/content', async (route) => {
    const body = await (await route.fetch()).json()
    body.content.pages.push({ slug: 'typed', title: { hy: 'Փորձ', en: 'Typed' }, body: { hy: '', en: 'We bring:\n- shirts\n- hoodies\nStreet 1\nYerevan' }, published: true })
    await route.fulfill({ json: body })
  })
  await page.goto('/p/typed')
  await expect(page.getByTestId('content-page').locator('li')).toHaveText(['shirts', 'hoodies'])
  await expect(page.getByTestId('content-page').locator('p').last().locator('br')).toHaveCount(1)
})

test('what was typed at the checkout stays when the way of delivery changes', async ({ page }) => {
  await page.goto('/product/monument-oversized-tee')
  await page.locator('.pdp__size:enabled').first().click()
  await page.getByRole('button', { name: 'Add to cart' }).first().click()
  await expect.poll(async () => (await (await page.request.get('/api/cart')).json()).items.length).toBe(1)
  await page.goto('/checkout')
  const phone = page.locator('input[type=tel]').first()
  const ways = page.locator('.option-card')
  await phone.fill('077 00 00 01')
  await ways.nth(1).click()
  const region = page.locator('select.select').first()
  await region.selectOption({ index: 3 })
  const chosen = await region.inputValue()
  await page.getByRole('button', { name: /place order/i }).first().click()
  await expect(region).toHaveValue(chosen)
  await ways.nth(2).click()
  await expect(phone).toHaveValue('077 00 00 01')
  await ways.nth(1).click()
  await expect(region).toHaveValue(chosen)
  await expect(phone).toHaveValue('077 00 00 01')
})
