import { readFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { expect, test, type Page } from '@playwright/test'
import { adminLogin, useEnglish, watchErrors } from './helpers'

/* The shop owner runs the whole site from the admin: products, categories, home page. */
test.describe.configure({ mode: 'serial' })
let admin: Page
let visitor: Page
const stamp = Date.now().toString(36)
const slug = 'e2e-tee-' + stamp
let productId = ''

test.beforeAll(async ({ browser }) => {
  admin = await browser.newPage()
  await adminLogin(admin)
  visitor = await browser.newPage()
  await useEnglish(visitor)
})
test.afterAll(async () => {
  await admin.close()
  await visitor.close()
})

const token = () => admin.evaluate(async () => (await (await fetch('/api/auth/refresh', { method: 'POST' })).json()).accessToken as string)
const call = async (method: string, url: string, data?: unknown) => admin.request.fetch('/api' + url, { method, data, headers: { authorization: 'Bearer ' + (await token()) } })
const shopHas = async () => (await (await visitor.request.get('/api/products?limit=48&sort=newest')).json()).items.some((p: { slug: string }) => p.slug === slug)

test('a new product gets a colour, sizes and a photo, and reaches the shop', async () => {
  const problems = watchErrors(admin)
  await admin.goto('/admin/products/new')
  await admin.getByLabel('Name (EN)').fill('E2E tee ' + stamp)
  await admin.getByLabel('Name (HY)').fill('Փորձնական շապիկ')
  await admin.getByLabel('SLUG').fill(slug)
  await expect(admin.getByLabel('Base price (AMD)')).toHaveValue('')
  await admin.getByLabel('Base price (AMD)').fill('9000')
  await admin.getByLabel('M width').fill('54')
  await admin.locator('form button[type=submit]').click()
  await expect(admin).toHaveURL(/\/admin\/products\/[a-f0-9]{24}$/)
  productId = admin.url().split('/').pop()!
  expect(await shopHas()).toBe(false)

  const color = admin.getByTestId('color-new')
  await color.getByLabel('Colour name (EN)').fill('Night')
  await color.getByLabel('Colour name (HY)').fill('Գիշեր')
  await color.getByRole('button', { name: /Add photo/ }).click()
  await color.getByTestId('image-file').setInputFiles(path.resolve('server/assets/bases/tee-white-front.jpg'))
  await expect(color.getByLabel('Photo 1 URL')).toHaveValue(/site-/)
  await color.getByLabel('Stock for each new size').fill('-3')
  await color.getByTestId('color-save').click()
  await expect(admin.getByText('The stock must be a whole number, 0 or more.')).toBeVisible()
  await color.getByLabel('Stock for each new size').fill('5')
  await color.getByTestId('color-save').click()
  await expect(admin.getByTestId('color-Night')).toBeVisible()
  // Complete, but hidden until somebody says so.
  expect(await shopHas()).toBe(false)
  await admin.getByLabel('Active', { exact: true }).check()
  await admin.locator('form button[type=submit]').click()
  await expect.poll(shopHas).toBe(true)

  await visitor.goto('/product/' + slug)
  await expect(visitor.locator('.pdp__size:enabled')).toHaveCount(4)
  await expect(visitor.locator('.pdp__stage img')).toHaveAttribute('src', /site-/)
  await visitor.getByText('Size chart (cm)').click()
  await expect(visitor.getByTestId('size-chart')).toContainText('54')
  expect(await shopHas()).toBe(true)
  expect(problems).toEqual([])
})

test('changing the price changes what the customer pays; a size with its own price keeps it', async () => {
  const color = admin.getByTestId('color-Night')
  await color.getByLabel('Price XL').fill('11000')
  await color.getByLabel('XXL', { exact: true }).check()
  await color.getByTestId('color-save').click()
  await expect(admin.getByText('Saved', { exact: true }).first()).toBeVisible()

  await admin.getByLabel('Base price (AMD)').fill('9500')
  await admin.locator('form button[type=submit]').click()
  await expect(color.getByLabel('Price M')).toHaveValue('9500')
  await expect(color.getByLabel('Price XL')).toHaveValue('11000')

  const { product } = await (await visitor.request.get('/api/products/' + slug)).json()
  const m = product.colors[0].sizes.find((s: { size: string }) => s.size === 'M')
  const quote = await visitor.request.post('/api/cart/quote', {
    data: { productId: product.id, variantId: m.variantId, quantity: 1, printConfiguration: { front: false, back: false }, premiumPrint: false },
  })
  expect((await quote.json()).quote.lineTotal).toBe(9500)
  expect(product.colors[0].sizes).toHaveLength(5)
  expect(product.sizeChart).toEqual([{ size: 'M', width: 54 }])
})

test('hiding changes only visibility, and an unordered product can be deleted', async () => {
  const before = (await (await call('GET', '/admin/products/' + productId)).json()).product
  await admin.goto('/admin/products?search=' + slug)
  const row = admin.locator('tr', { hasText: slug })
  await row.getByRole('button', { name: 'Hide' }).click()
  await expect(row.getByRole('button', { name: 'Show' })).toBeVisible()
  expect(await shopHas()).toBe(false)
  const after = (await (await call('GET', '/admin/products/' + productId)).json()).product
  expect({ ...after, active: true }).toEqual({ ...before, active: true })

  await row.getByRole('button', { name: 'Delete' }).click()
  await admin.getByTestId('confirm-ok').click()
  await expect(row).toHaveCount(0)
  expect((await call('GET', '/admin/products/' + productId)).status()).toBe(404)
})

test('categories are created, shown, protected while in use and deleted', async () => {
  await admin.goto('/admin/categories')
  await admin.getByTestId('category-add').click()
  const editor = admin.getByTestId('category-new')
  await editor.getByLabel('Name (EN)').fill('E2E kind ' + stamp)
  await editor.getByTestId('category-save').click()
  const mine = admin.getByTestId('category-e2e-kind-' + stamp)
  await expect(mine).toBeVisible()
  await visitor.goto('/collections')
  await expect(visitor.locator('.collections').getByText('E2E kind ' + stamp)).toBeVisible()

  await admin.getByTestId('category-t-shirts').getByRole('button', { name: 'Delete' }).click()
  await admin.getByTestId('confirm-ok').click()
  await expect(admin.getByText(/still has \d+ products/)).toBeVisible()

  await mine.getByRole('button', { name: 'Delete' }).click()
  await admin.getByTestId('confirm-ok').click()
  await expect(mine).toHaveCount(0)
})

test('home sections, menu, ready designs and the story follow the admin', async () => {
  const original = (await (await call('GET', '/admin/content')).json()).content
  try {
    await admin.goto('/admin/content')
    await admin.getByTestId('section-steps').getByRole('checkbox').uncheck()
    await admin.getByTestId('section-garments').getByLabel('Title (EN)', { exact: true }).fill('Choose a garment ' + stamp)
    await admin.getByTestId('menu-1').getByRole('checkbox').uncheck()
    await admin.getByTestId('template-add').click()
    await admin.getByTestId('template-0').getByLabel('Name (EN)').fill('Own design ' + stamp)
    await admin.getByTestId('template-0').getByLabel('Word', { exact: true }).fill('ԱՆԻ')
    await admin.getByTestId('chapter-0').getByLabel('Chapter title (EN)').fill('Chapter ' + stamp)
    await admin.getByTestId('content-save').click()
    await expect(admin.getByText('Saved', { exact: true }).first()).toBeVisible()

    await visitor.goto('/')
    await expect(visitor.getByRole('heading', { name: 'Choose a garment ' + stamp })).toBeVisible()
    await expect(visitor.locator('.how__steps')).toHaveCount(0)
    await expect(visitor.locator('.header__nav a', { hasText: original.menu[1].label.en })).toHaveCount(0)
    await visitor.getByTestId('ready-design').filter({ hasText: 'Own design ' + stamp }).click()
    await expect(visitor).toHaveURL(/\/studio\/[a-z0-9-]+$/)
    await expect(visitor.getByRole('button', { name: /ADD TO CART/i }).first()).toBeEnabled()
    await visitor.goto('/story')
    await expect(visitor.getByRole('heading', { name: 'Chapter ' + stamp })).toBeVisible()
  } finally {
    expect((await call('PUT', '/admin/content', original)).ok()).toBe(true)
  }
})

test('the home page still leads to a studio when the white tee is hidden', async () => {
  const apex = (await (await visitor.request.get('/api/products/apex-t-shirt')).json()).product.id as string
  try {
    expect((await call('PUT', '/admin/products/' + apex, { active: false })).ok()).toBe(true)
    await visitor.goto('/')
    await expect(visitor.getByTestId('tryon-continue')).toHaveAttribute('href', /\/studio\/(?!apex)[a-z0-9-]+\?/)
    await visitor.getByTestId('tryon-continue').click()
    await expect(visitor.getByRole('button', { name: /ADD TO CART/i }).first()).toBeEnabled()
  } finally {
    await call('PUT', '/admin/products/' + apex, { active: true })
  }
})

test('delivery wording and discounts can be edited, and a broken value is refused', async () => {
  const { settings } = await (await call('GET', '/admin/settings')).json()
  expect((await call('PUT', '/admin/settings/delivery', { value: { methods: [] } })).status()).toBe(422)
  try {
    await admin.goto('/admin/settings')
    await admin.getByLabel('Time (EN)').first().fill('same day ' + stamp)
    await admin.getByRole('button', { name: 'Save' }).first().click()
    await expect(admin.getByText('Saved', { exact: true }).first()).toBeVisible()
    await visitor.goto('/product/apex-t-shirt')
    await expect(visitor.locator('.pdp__accordion').last()).toContainText('same day ' + stamp)
    await expect(visitor.getByTestId('quantity-tiers')).toContainText('%')
  } finally {
    expect((await call('PUT', '/admin/settings/delivery', { value: settings.delivery })).ok()).toBe(true)
  }
})

test('what a customer puts on the shirt reaches the admin as a full-quality print file', async () => {
  // A WebP, a phone photo tagged as turned, and a logo with empty margins: each once came out wrong.
  const art = (w: number, h: number) =>
    sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#1c7c54"/><rect width="${w / 2}" height="${h / 4}" fill="#fd0"/></svg>`))
  const webp = await art(2400, 1600).webp().toBuffer()
  const phone = await sharp(await art(1500, 2000).rotate(-90).jpeg().toBuffer()).withMetadata({ orientation: 6 }).jpeg().toBuffer()
  const logo = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><style>.a{fill:#d22}</style><rect class="a" x="80" y="80" width="40" height="40"/></svg>')

  await visitor.goto('/studio/apex-t-shirt')
  const input = visitor.locator('input[type=file]').first()
  const layers = visitor.locator('.studio__left')
  for (const file of [
    { name: 'flower.webp', mimeType: 'image/webp', buffer: webp },
    { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: phone },
    { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: logo },
  ]) {
    await visitor.getByRole('tab', { name: 'Upload' }).click()
    await input.setInputFiles(file)
    await visitor.getByRole('tab', { name: 'Layers' }).click()
    await expect(layers.getByText(file.name).first()).toBeVisible()
  }
  await visitor.getByRole('button', { name: /ADD TO CART/i }).first().click()
  const review = visitor.getByTestId('review-dialog')
  await review.locator('.filters__size:enabled').first().click()
  await visitor.getByTestId('review-preview').screenshot({ path: test.info().outputPath('seen.png') })
  await visitor.getByTestId('review-confirm').click()
  await expect(visitor).toHaveURL(/\/cart/)

  await admin.goto('/admin/designs')
  const card = admin.locator('.design-card').first()
  await expect(card.getByTestId('originals').getByRole('button')).toHaveCount(3)
  await expect(card.getByTestId('originals')).toContainText('1500×2000')
  const save = async (button: ReturnType<typeof card.getByRole>) => {
    const [file] = await Promise.all([admin.waitForEvent('download'), button.click()])
    await file.saveAs(test.info().outputPath(file.suggestedFilename()))
    return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) }
  }
  // The first try meets a server that is just restarting; the page tries again by itself.
  let refused = false
  await admin.route('**/export?format=PDF*', (route) => {
    if (refused) return route.continue()
    refused = true
    return route.abort('connectionrefused')
  })
  const pdf = await save(card.getByRole('button', { name: /PDF/ }))
  expect(refused).toBe(true)
  expect(pdf.name).toMatch(/-front\.pdf$/)
  const text = pdf.bytes.toString('latin1')
  expect(text.slice(0, 5)).toBe('%PDF-')
  // Both pictures sit in the file with every pixel the customer sent.
  expect(text).toMatch(/\/Width 2400\s+\/Height 1600/)
  expect(text).toMatch(/\/Width 1500\s+\/Height 2000/)

  const originals: Buffer[] = []
  for (const i of [0, 1, 2]) originals.push((await save(card.getByTestId('originals').getByRole('button').nth(i))).bytes)
  expect(originals.some((b) => b.equals(webp))).toBe(true)
  expect(originals.some((b) => b.equals(phone))).toBe(true)
  expect((await visitor.request.get('/api/admin/designs/' + '0'.repeat(24) + '/export')).status()).toBe(401)
})

test('another admin can be added and signs in; the same address is not added twice', async ({ browser }) => {
  const email = 'staff-' + stamp + '@example.com'
  const password = 'Test-' + stamp + '-Pass1'
  const add = async () => {
    await admin.getByTestId('staff-add').click()
    const form = admin.getByTestId('staff-form')
    await form.getByLabel('First name').fill('Second')
    await form.getByLabel('Email').fill(email)
    await form.getByLabel('Password', { exact: true }).fill(password)
    await form.getByLabel('Role').selectOption('ADMIN')
    await form.getByRole('button', { name: 'Add' }).click()
  }
  await admin.goto('/admin/users')
  await add()
  await expect(admin.getByText(email)).toBeVisible()
  await add()
  await expect(admin.getByText(/already has access/)).toBeVisible()

  const second = await browser.newPage()
  await second.goto('/admin/login')
  await second.locator('input').nth(0).fill(email)
  await second.locator('input').nth(1).fill(password)
  await second.locator('button[type=submit]').click()
  await expect(second).toHaveURL(/\/admin$/)
  await second.close()
  const { items } = await (await call('GET', '/admin/users')).json()
  const id = items.find((u: { email: string }) => u.email === email).id
  expect((await call('PATCH', '/admin/users/' + id, { role: 'CUSTOMER', isActive: false })).ok()).toBe(true)
})

test('the old products are not hidden while nothing new is on sale', async () => {
  const fresh = await Promise.all(['classic-tee', 'wide-tee', 'classic-hoodie'].map((s) => visitor.request.get('/api/products/' + s)))
  test.skip(fresh.some((r) => r.ok()), 'a new garment is on sale here, so the button would really hide the old ones')
  const total = async () => (await (await visitor.request.get('/api/products')).json()).total as number
  const before = await total()
  await admin.goto('/admin/products')
  await admin.getByTestId('retire-first').click()
  await admin.getByRole('button', { name: 'Hide', exact: true }).last().click()
  await expect(admin.getByText(/the shop would be left empty/)).toBeVisible()
  expect(await total()).toBe(before)
})
