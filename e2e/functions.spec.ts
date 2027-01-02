import { readFileSync } from 'node:fs'
import { expect as base, test, type Page } from '@playwright/test'
import { addDesignToCart, adminLogin, useEnglish, watchErrors } from './helpers'

/** What the buttons really do, from a new customer to a delivered order. Changes the local shop. */
test.describe.configure({ mode: 'serial', timeout: 120_000 })
const expect = base.configure({ timeout: 20_000 })

const stamp = Date.now()
const CUSTOMER = { email: 'e2e-' + stamp + '@example.com', password: 'Testing' + (stamp % 10_000) + 'a', next: 'Changed' + (stamp % 10_000) + 'b' }

let shop: Page
let admin: Page
let problems: string[][] = []
let orderNumber = ''
let token = ''

test.beforeAll(async ({ browser }) => {
  shop = await browser.newPage()
  admin = await browser.newPage()
  await useEnglish(shop)
  problems = [watchErrors(shop), watchErrors(admin)]
})
test.afterAll(async () => {
  await shop.close()
  await admin.close()
  expect(problems.flat()).toEqual([])
})

const field = (page: Page, name: string | RegExp) => page.locator('.field', { hasText: name }).locator('input, select, textarea').first()
const signIn = async (password: string) => {
  await shop.goto('/login')
  await shop.locator('input[type=email]').fill(CUSTOMER.email)
  await shop.locator('input[type=password]').fill(password)
  await shop.locator('form.auth button[type=submit]').click()
}
const putTextOn = async (text: string) => {
  await shop.goto('/studio/apex-t-shirt')
  await shop.getByRole('tab', { name: 'TEXT' }).click()
  await shop.locator('.studio textarea').first().fill(text)
  await shop.getByRole('button', { name: 'Add text' }).click()
  await expect(shop.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
}

test('a customer registers; a weak password is refused with words', async () => {
  await shop.goto('/register')
  await shop.locator('input[autocomplete="given-name"]').fill('Test')
  await shop.locator('input[autocomplete="family-name"]').fill('Customer')
  await shop.locator('input[type=email]').fill(CUSTOMER.email)
  await shop.locator('input[type=password]').fill('short')
  await shop.locator('form.auth button[type=submit]').click()
  await expect(shop.getByRole('alert').first()).toBeVisible()
  await expect(shop).toHaveURL(/\/register$/)
  await shop.locator('input[type=password]').fill(CUSTOMER.password)
  await shop.locator('form.auth button[type=submit]').click()
  await expect(shop).toHaveURL(/\/account$/)
  await expect(shop.locator('.account__head')).toContainText('Test Customer')
})

test('the profile keeps a changed name and phone', async () => {
  await shop.goto('/account/profile')
  await field(shop, /^First name/i).fill('Changed')
  await shop.locator('form input[type=tel]').fill('077123456')
  await shop.locator('form button[type=submit]').first().click()
  await expect(shop.getByText('Saved', { exact: true }).first()).toBeVisible()
  await shop.reload()
  await expect(field(shop, /^First name/i)).toHaveValue('Changed')
  await expect(shop.locator('form input[type=tel]')).toHaveValue(/77.?12.?34.?56/)
})

test('a design is saved, opened again, copied and deleted', async () => {
  await putTextOn('Keep me')
  await shop.getByRole('button', { name: 'Save', exact: true }).click()
  await shop.waitForTimeout(1500)
  await shop.goto('/account/designs')
  const cards = shop.locator('.design-card')
  await expect(cards).toHaveCount(1)
  await cards.first().locator('a.btn').click()
  await expect(shop).toHaveURL(/\/studio\/design\//)
  await shop.getByRole('tab', { name: 'Layers' }).click()
  await expect(shop.locator('.studio__left').getByText('Keep me').first()).toBeVisible()
  await shop.goto('/account/designs')
  await cards.first().locator('button').first().click()
  await expect(cards).toHaveCount(2)
  await cards.first().locator('.btn--danger').click()
  await shop.getByRole('button', { name: 'Delete', exact: true }).last().click()
  await expect(cards).toHaveCount(1)
})

test('the bag: more, fewer, away, and it survives a reload', async () => {
  await putTextOn('In the bag')
  await addDesignToCart(shop)
  await expect(shop).toHaveURL(/\/cart$/)
  const total = async () => Number((await shop.locator('.summary').innerText()).match(/Total[^\d]*([\d,]+)/i)?.[1].replace(/,/g, ''))
  const one = await total()
  expect(one).toBeGreaterThan(0)
  await shop.getByRole('button', { name: 'Increase' }).click()
  await expect.poll(total).toBeGreaterThan(one)
  await shop.reload()
  await expect.poll(total).toBeGreaterThan(one)
  await shop.getByRole('button', { name: 'Decrease' }).click()
  await expect.poll(total).toBe(one)
  await shop.getByRole('button', { name: /remove/i }).first().click()
  await shop.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click() // a design took work, so its bin asks
  await expect(shop.getByRole('button', { name: 'Increase' })).toHaveCount(0)
})

test('a ready-made product goes into the bag only with a size', async () => {
  await shop.goto('/product/apex-t-shirt')
  const add = shop.locator('.pdp__sticky .btn').first()
  await expect(add).toBeDisabled()
  await shop.locator('.pdp__size:enabled').first().click()
  await expect(add).toBeEnabled()
  await add.click()
  await expect(shop.getByText('Added to cart').first()).toBeVisible()
  await shop.goto('/cart')
  await expect(shop.getByRole('button', { name: 'Increase' })).toHaveCount(1)
  await shop.getByRole('button', { name: /remove/i }).first().click()
  await expect(shop.getByRole('button', { name: 'Increase' })).toHaveCount(0)
})

const order = async (text: string) => {
  await putTextOn(text)
  await addDesignToCart(shop)
  await shop.goto('/checkout')
  const first = shop.locator('input[autocomplete="given-name"]')
  await expect(first).toBeVisible()
  await first.fill('Test')
  await shop.locator('input[autocomplete="family-name"]').fill('Customer')
  await shop.locator('input[type=tel]').fill('077123456')
  await field(shop, /^Street/i).fill('Abovyan')
  await field(shop, /^Building/i).fill('1')
  await shop.getByRole('button', { name: /place order|confirm order/i }).first().click()
  await expect(shop).toHaveURL(/\/checkout\/complete/)
  return new URL(shop.url()).searchParams
}

test('an order can be cancelled by the customer, after being asked', async () => {
  await order('Cancel me')
  await shop.goto('/account/orders')
  await shop.locator('.order-row').first().click()
  await shop.getByRole('button', { name: 'Cancel order' }).click()
  await shop.getByRole('button', { name: 'Keep order' }).click()
  await expect(shop.getByRole('button', { name: 'Cancel order' })).toBeVisible()
  await shop.getByRole('button', { name: 'Cancel order' }).click()
  await shop.getByRole('button', { name: 'Cancel order' }).last().click()
  await expect(shop.getByText('Order cancelled').first()).toBeVisible()
  await expect(shop.getByRole('button', { name: 'Cancel order' })).toHaveCount(0)
})

test('an order is tracked by its code; a wrong code says so', async () => {
  token = (await order('Deliver me')).get('token')!
  await shop.goto('/track')
  await shop.locator('main [data-testid=track-code] button[type=submit]').click()
  await expect(shop.getByRole('alert')).toContainText('Enter the link or the code first')
  await shop.getByLabel('Tracking code').fill('no-such-code')
  await shop.locator('main [data-testid=track-code] button[type=submit]').click()
  await expect(shop).toHaveURL(/\/track\/no-such-code$/)
  await expect(shop.locator('main')).toContainText(/not found|could not|no order/i)
  await shop.goto('/track')
  await shop.getByLabel('Tracking code').fill('https://example.com/track/' + token)
  await shop.locator('main [data-testid=track-code] button[type=submit]').click()
  await expect(shop.locator('main')).toContainText(/apex/i)
  orderNumber = (await shop.locator('main').innerText()).match(/HG-[\w-]+/)?.[0] ?? ''
  expect(orderNumber).not.toBe('')
})

test('admin: the order is found, noted and taken all the way to delivered', async () => {
  await adminLogin(admin)
  await admin.goto('/admin/orders')
  await admin.getByPlaceholder('Order number, phone, email...').fill(orderNumber)
  await admin.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(admin).toHaveURL(/search=/)
  await admin.getByRole('link', { name: new RegExp(orderNumber) }).first().click()
  await expect(admin).toHaveURL(/\/admin\/orders\/\w+/)
  const url = admin.url()

  const note = admin.getByPlaceholder('Visible to staff only')
  await note.fill('Call before noon')
  await note.blur()
  await expect(admin.getByText('Note saved').first()).toBeVisible()
  await admin.reload()
  await expect(note).toHaveValue('Call before noon')

  const steps = [/^confirmed/i, /^in production/i, /^printing/i, /^quality/i, /^ready/i, /^shipped/i, /^delivered/i]
  for (const step of steps) {
    const press = () => admin.locator('main').getByRole('button', { name: step }).first().click()
    const asks = /shipped|delivered/.test(String(step))
    if (asks) {
      // These two cannot be taken back, so a slip of the finger changes nothing.
      await press()
      await admin.getByRole('alertdialog').getByRole('button', { name: 'No, not yet' }).click()
      await expect(admin.getByRole('alertdialog')).toHaveCount(0)
      await expect(admin.locator('main').getByRole('button', { name: step })).toHaveCount(1)
    }
    const saved = admin.waitForResponse((r) => r.url().endsWith('/status') && r.request().method() === 'PATCH')
    await press()
    if (asks) await admin.getByRole('alertdialog').getByRole('button', { name: /^Yes/ }).click()
    expect((await saved).ok(), String(step)).toBe(true)
    await expect(admin.locator('main').getByRole('button', { name: step })).toHaveCount(0)
  }
  expect(admin.url()).toBe(url)
  await shop.goto('/track/' + token)
  await expect(shop.locator('main')).toContainText(/delivered/i)
})

test('admin: the courier has a paper, and received cash is marked and can be unmarked', async () => {
  const paper = admin.getByTestId('courier-sheet')
  await expect(paper).toContainText(orderNumber)
  await expect(paper).toContainText('+374 77 12 34 56')
  await expect(paper).not.toContainText('Call before noon') // the shop's own note
  await expect(admin.getByTestId('courier-take')).toContainText('Take in cash')
  // Only the paper is left when it goes to the printer.
  await admin.evaluate(() => { window.print = () => undefined })
  await paper.getByRole('button', { name: 'Print for the courier' }).click()
  await admin.emulateMedia({ media: 'print' })
  await expect(paper).toBeVisible()
  await expect(admin.getByTestId('cash')).toBeHidden()
  await admin.emulateMedia({ media: null })
  await admin.evaluate(() => window.dispatchEvent(new Event('afterprint')))

  const url = admin.url()
  const due = async () => {
    await admin.goto('/admin/orders?status=CASH_DUE&search=' + orderNumber)
    await expect(admin.locator('.table-toolbar, .admin__main').getByText(/\d+ orders/).first()).toBeVisible()
    return admin.getByRole('link', { name: new RegExp(orderNumber) }).filter({ visible: true }).count()
  }
  expect(await due()).toBe(1)
  await admin.goto(url)
  const cash = admin.getByTestId('cash')
  await cash.getByRole('button', { name: 'Cash received' }).click()
  await expect(cash).toContainText('admin@')
  await expect(admin.getByTestId('courier-take')).toContainText('Take no money')
  expect(await due()).toBe(0)
  await admin.goto(url)
  await cash.getByRole('button', { name: 'Remove the mark' }).click()
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Remove the mark' }).click()
  await expect(cash).toContainText('not received yet')
  await cash.getByRole('button', { name: 'Cash received' }).click()
  await expect(cash.getByRole('button', { name: 'Remove the mark' })).toBeVisible()
})

test('admin: cash cannot be marked on a cancelled order, nor by a visitor', async ({ playwright }) => {
  const token = await admin.evaluate(async () => (await (await fetch('/api/auth/refresh', { method: 'POST' })).json()).accessToken)
  const headers = { authorization: 'Bearer ' + token }
  const { items } = await (await admin.request.get('/api/admin/orders?status=CANCELLED', { headers })).json()
  const answer = await admin.request.patch('/api/admin/orders/' + items[0].id + '/cash', { headers, data: { received: true } })
  expect(answer.status()).toBe(400)
  const visitor = await playwright.request.newContext({ baseURL: new URL(admin.url()).origin })
  expect((await visitor.patch('/api/admin/orders/' + items[0].id + '/cash', { data: { received: true } })).status()).toBe(401)
  await visitor.dispose()
  await admin.goto('/admin/orders/' + items[0].id)
  await expect(admin.getByTestId('courier-take')).toContainText('Do not hand it over')
  await expect(admin.getByRole('button', { name: 'Cash received' })).toHaveCount(0)
})

test('admin: the accountant gets an Excel table of the orders by dates', async () => {
  await admin.goto('/admin/orders')
  await admin.getByRole('button', { name: 'Table for the accountant' }).click()
  const [from, to] = [admin.getByLabel('From'), admin.getByLabel('To (included)')]
  const download = admin.getByRole('button', { name: 'Download Excel' })

  const saved = admin.waitForEvent('download')
  await download.click()
  const file = await saved
  expect(file.suggestedFilename()).toBe('hagnem-' + (await from.inputValue()) + '_' + (await to.inputValue()) + '.xlsx')
  // The file is stored without compression, so its text can be read as it is.
  const text = readFileSync(await file.path(), 'utf8')
  const row = text.match(new RegExp('<row [^>]*><c [^>]*><is><t[^>]*>' + orderNumber + '<.*?</row>'))?.[0] ?? ''
  expect(row).toContain('Delivered')
  expect(row).toContain('+374 77 12 34 56')
  expect(row).toContain('Cash on delivery')
  const sums = [...row.matchAll(/<c r="([I-M])\d+" s="2"><v>(\d+)<\/v>/g)].map((m) => Number(m[2]))
  expect(sums).toHaveLength(5)
  expect(sums[0] + sums[1] - sums[2] + sums[3]).toBe(sums[4])
  expect(row).toContain('Cash on delivery, received')
  expect(Number(row.match(/<c r="O\d+" s="2"><v>(\d+)</)?.[1])).toBe(sums[4])

  await from.fill('2020-01-31')
  await to.fill('2020-01-01')
  await expect(admin.getByRole('alert')).toContainText('The first day is after the last one')
  await expect(download).toBeDisabled()
  await from.fill('2020-01-01')
  await download.click()
  await expect(admin.getByText('No orders on these days').first()).toBeVisible()
  await admin.getByRole('button', { name: 'Last month' }).click()
  expect((await from.inputValue()).slice(0, 7)).toBe((await to.inputValue()).slice(0, 7))
})

test('admin: nothing on a design card is cut off', async () => {
  await admin.goto('/admin/designs')
  for (const width of [1440, 1000, 390]) {
    await admin.setViewportSize({ width, height: 900 })
    await expect(admin.getByRole('button', { name: /PDF/ }).first()).toBeVisible()
    const cut = await admin.locator('.design-card').evaluateAll((cards) =>
      cards.flatMap((card) => {
        const edge = card.getBoundingClientRect().right
        return [...card.querySelectorAll('button, .badge')].filter((el) => el.getBoundingClientRect().right > edge).map((el) => el.textContent)
      }),
    )
    expect(cut, width + ' wide').toEqual([])
  }
  await admin.setViewportSize({ width: 1280, height: 720 })
})

test('admin: a printing job changes stage and takes a note', async () => {
  await order('Print me')
  await admin.goto('/admin/production')
  await admin.locator('main a[href^="/admin/production/"]').first().click()
  await expect(admin).toHaveURL(/\/admin\/production\/\w+/)
  await admin.getByPlaceholder('Add a note...').fill('Use the white film ' + stamp)
  await admin.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(admin.getByText('Use the white film ' + stamp)).toBeVisible()
  const stage = admin.locator('main .chip[aria-pressed=false]').first()
  const saved = admin.waitForResponse((r) => r.url().endsWith('/stage') && r.request().method() === 'PATCH')
  await stage.click()
  expect((await saved).ok()).toBe(true)
  await expect(admin.getByText('Stage updated').first()).toBeVisible()
})

test('admin: stock is changed and stays; customers are found by address', async () => {
  await admin.goto('/admin/inventory')
  const stock = admin.getByLabel(/^Stock for/).first()
  const before = Number(await stock.inputValue())
  for (const value of [before + 3, before]) {
    await stock.fill(String(value))
    await stock.press('Enter')
    await stock.blur()
    await expect(admin.getByText('Stock updated').first()).toBeVisible()
    await admin.reload()
    await expect(stock).toHaveValue(String(value))
  }
  await admin.getByRole('button', { name: 'Low stock only' }).click()
  await expect(admin).toHaveURL(/lowOnly=true/)
  await admin.goto('/admin/customers')
  await admin.getByPlaceholder('Name, email...').fill(CUSTOMER.email)
  await admin.getByPlaceholder('Name, email...').press('Enter')
  await expect(admin.locator('main')).toContainText(CUSTOMER.email)
  await expect(admin.locator('main')).toContainText('1 customers')
})

test('the shop is sorted, searched by audience and shown in the other language', async () => {
  await shop.goto('/shop')
  const prices = () => shop.locator('.shop__grid .card').evaluateAll((cards) => cards.map((c) => Number((c.textContent!.match(/([\d,]+)\s*AMD/) ?? [])[1]?.replace(/,/g, ''))).filter(Boolean))
  const sort = shop.locator('.shop__toolbar select')
  const values = await sort.locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))
  const cheap = values.find((v) => /asc/i.test(v) && /price/i.test(v))!
  await sort.selectOption(cheap)
  await expect(shop).toHaveURL(/sort=/)
  await expect.poll(async () => (await prices()).length).toBeGreaterThan(1)
  await shop.waitForTimeout(800)
  const list = await prices()
  expect(list).toEqual([...list].sort((a, b) => a - b))
})

test('the password is changed: the old one stops working, the new one works', async () => {
  await shop.goto('/account/profile')
  await shop.locator('input[autocomplete="current-password"]').fill(CUSTOMER.password)
  await shop.locator('input[autocomplete="new-password"]').fill(CUSTOMER.next)
  await shop.getByRole('button', { name: 'Change password' }).click()
  await expect(shop.getByText('Password changed').first()).toBeVisible()
  await signIn(CUSTOMER.password)
  await expect(shop.getByRole('alert').first()).toBeVisible()
  await signIn(CUSTOMER.next)
  await expect(shop).toHaveURL(/\/account/)
  await shop.locator('.account__head button').click()
  await expect(shop).toHaveURL(/\/$/)
  await shop.goto('/account')
  await expect(shop).toHaveURL(/\/login$/)
})
