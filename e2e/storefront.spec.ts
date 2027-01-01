import { expect, test } from '@playwright/test'
import { useEnglish, watchErrors } from './helpers'

test.beforeEach(async ({ page }) => useEnglish(page))

test('home: hero, tiles, printable products, steps, no console errors', async ({ page }) => {
  const problems = watchErrors(page)
  await page.goto('/')
  await expect(page.getByTestId('announcement')).toBeVisible()
  await expect(page.getByTestId('home-hero').getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.kind')).toHaveCount(6)
  await expect(page.getByTestId('design-card').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How to order' })).toBeVisible()
  // Every image on the page must actually have loaded: no broken photos.
  await page.waitForLoadState('networkidle')
  const broken = await page.$$eval('img', (imgs) => imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src))
  expect(broken).toEqual([])
  expect(problems).toEqual([])
})

test('hero: a typed word and a drawing go onto the shirt and on into the studio', async ({ page }) => {
  await page.goto('/')
  const hero = page.getByTestId('home-hero')
  await expect(hero.locator('.tee text')).toHaveText('Yerevan')
  await page.getByTestId('tryon-word').fill('Ani 25')
  await expect(hero.locator('.tee text')).toHaveText('Ani 25')
  await hero.getByRole('button', { name: 'Heart' }).click()
  await expect(hero).toHaveAttribute('data-look', 'heart')
  await page.getByTestId('tryon-continue').click()
  await expect(page).toHaveURL(/\/studio\/(apex-t-shirt|classic-tee)(\?.*)?$/)
  // The drawing and the word arrive as two separate, editable pieces.
  await page.getByRole('tab', { name: 'Layers' }).click()
  await expect(page.locator('.studio__left').getByText('Ani 25').first()).toBeVisible()
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
})

test('home: a ready design opens in the studio already on the shirt', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('ready-design').first().click()
  await expect(page).toHaveURL(/\/studio\/(apex-t-shirt|classic-tee)(\?.*)?$/)
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
})

test('home: photo cards managed in the admin link to the shop', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('hero-card')).toHaveCount(2)
  await page.getByTestId('hero-card').first().click()
  await expect(page).toHaveURL(/\/shop\//)
})

test('shop: a tab is shown only when it chooses, and then it does', async ({ page }) => {
  const list = async (query: string) => (await (await page.request.get('/api/products?limit=48&' + query)).json()) as { total: number; items: Array<{ audience: string; customization: { enabled: boolean } }> }
  const facets = await (await page.request.get('/api/products/facets')).json()
  const all = (await list('')).total
  await page.goto('/shop')
  await expect(page.locator('.card').first()).toBeVisible()
  const tabs = page.getByTestId('audience-tabs').locator('a')
  for (const [value, label] of [['WOMEN', 'Women'], ['MEN', 'Men'], ['KIDS', 'Kids']]) {
    const shown = facets.audiences.includes(value) && facets.audiences.length > 1
    await expect(tabs.getByText(label, { exact: true }).or(tabs.filter({ hasText: new RegExp('^' + label + '$') }))).toHaveCount(shown ? 1 : 0)
  }
  // Children are never shown grown-ups' sizes.
  expect((await list('audience=KIDS')).items.every((p) => p.audience === 'KIDS')).toBe(true)
  if (facets.printableDiffers) {
    await tabs.filter({ hasText: 'Printable' }).click()
    await expect(page).toHaveURL(/printable=true/)
    const some = await list('printable=true')
    expect(some.total).toBeLessThan(all)
    await expect(page.locator('.shop__toolbar .numeric')).toContainText(String(some.total))
  }
})

test('shop: colour, size and price in the filter panel narrow the list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/shop')
  const facets = await (await page.request.get('/api/products/facets')).json()
  await page.locator('.shop__toolbar .btn').click()
  const sheet = page.getByRole('dialog')
  const colour = facets.colors[0]
  await sheet.getByRole('button', { name: new RegExp(colour.color) }).or(sheet.getByLabel(new RegExp(colour.color))).first().click()
  await expect(page).toHaveURL(/color=/)
  const { total } = await (await page.request.get('/api/products?color=' + encodeURIComponent(colour.color))).json()
  expect(total).toBe(colour.count)
  await expect(sheet).toContainText(String(total))
})

test('shop categories, product page and studio link', async ({ page }) => {
  for (const path of ['/shop/t-shirts', '/shop/hoodies', '/shop/oversized', '/shop/sweatshirts', '/collections', '/story']) {
    const res = await page.goto(path)
    expect(res?.status()).toBeLessThan(400)
    await expect(page.locator('main')).toBeVisible()
  }
  await page.goto('/shop?printable=true')
  await page.locator('.card a').first().click()
  await expect(page).toHaveURL(/\/product\//)
  await expect(page.getByRole('link', { name: /design|studio|customi/i }).first()).toBeVisible()
})

test('content page /p/how-to-order renders and unknown page is 404', async ({ page }) => {
  await page.goto('/p/how-to-order')
  await expect(page.getByTestId('content-page').getByRole('heading', { level: 1 })).toHaveText(/How to order/i)
  await expect(page.getByTestId('content-page').locator('ol li').first()).toBeVisible()
  await page.goto('/p/does-not-exist')
  await expect(page.getByTestId('content-page')).toHaveCount(0)
})

test('auth pages, cart, tracking render', async ({ page }) => {
  for (const path of ['/login', '/register', '/cart', '/track']) {
    const res = await page.goto(path)
    expect(res?.status()).toBeLessThan(400)
    await expect(page.locator('main')).toBeVisible()
  }
})

test('mobile home has no horizontal scroll @mobile', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('home-hero')).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})

test('footer shows only contacts the shop has filled in', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('footer')).toBeVisible()
  await expect(page.locator('footer')).not.toContainText('77 000 000')
  await expect(page.locator('footer a[href="tel:"], footer a[href="mailto:"]')).toHaveCount(0)
})

test('opening a section of the product page leaves the photograph where it is', async ({ page }) => {
  await useEnglish(page)
  await page.setViewportSize({ width: 1000, height: 650 })
  await page.goto('/product/apex-t-shirt')
  const last = page.locator('.pdp__accordion').last()
  await last.locator('summary').scrollIntoViewIfNeeded()
  const top = () => page.locator('.pdp__gallery').evaluate((e) => Math.round(e.getBoundingClientRect().top + window.scrollY))
  const before = await top()
  await last.locator('summary').click()
  await expect(last.locator('p')).toBeVisible()
  await page.waitForTimeout(500)
  expect(await top()).toBe(before)
})

test('the price of the back is said before the studio, not after a picture is placed', async ({ page }) => {
  await page.goto('/product/apex-t-shirt')
  await expect(page.getByTestId('back-price')).toContainText('2,500')
})

test('a tab left open while the site was updated still opens the next page', async ({ page }) => {
  test.skip(!process.env.E2E_URL, 'the page files exist only in the built site')
  await useEnglish(page)
  await page.goto('/')
  let asked = 0
  await page.route(/\/assets\/Login-.*\.js/, (route) => (asked++ ? route.continue() : route.fulfill({ status: 404, body: '' })))
  await page.locator('a[href="/login"]').first().click()
  await expect(page.locator('input[type=password]')).toBeVisible()
  expect(asked).toBeGreaterThan(1)

  // When the file stays away, words and a way out instead of an empty window.
  await page.route(/\/assets\/Register-.*\.js/, (route) => route.fulfill({ status: 404, body: '' }))
  await page.locator('a[href="/register"]').first().click()
  await expect(page.getByTestId('page-broken').getByRole('button', { name: 'Try again' })).toBeVisible()
})

for (const width of [320, 1440]) {
  test('the look and the language are chosen from lists in the header at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    const header = page.locator('.header')
    await header.getByRole('button', { name: /: Dark/ }).click()
    const list = header.getByRole('menu')
    const box = (await list.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    await list.getByRole('menuitemradio', { name: 'Light' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(list).toHaveCount(0)

    // The keyboard: down to the other language, Enter; then Escape and a press elsewhere close it.
    const language = header.getByRole('button', { name: /: (Հայերեն|English)$/ })
    await language.press('Enter')
    await expect(list.getByRole('menuitemradio', { name: 'English' })).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/քո/i)
    await language.click()
    await page.keyboard.press('Escape')
    await expect(list).toHaveCount(0)
    await language.click()
    await expect(list).toBeVisible()
    await page.mouse.click(10, 700)
    await expect(list).toHaveCount(0)

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })
}

test('the footer shows the address on a map and only the payments that work', async ({ page }) => {
  await page.goto('/')
  const usable = ((await (await page.request.get('/api/payments/methods')).json()).methods as Array<{ provider: string; available: boolean }>).filter((m) => m.available)
  await expect(page.getByTestId('footer-payments').locator('li')).toHaveCount(usable.length)
  await expect(page.getByTestId('footer-map').locator('iframe')).toHaveAttribute('src', /q=Yerevan/)
})

test('the announcement can be closed and stays closed until its text changes', async ({ page }) => {
  await page.goto('/')
  const line = page.getByTestId('announcement')
  await line.getByRole('button', { name: 'Close the announcement' }).click()
  await expect(line).toHaveCount(0)
  await page.goto('/shop')
  await expect(page.locator('.header')).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(line).toHaveCount(0)
  await page.evaluate(() => localStorage.setItem('dn.announcement-closed', 'an older text'))
  await page.reload()
  await expect(line).toBeVisible()
})

test('collections: a ready design opens in the studio on its garment, colour and side', async ({ page }) => {
  const { content } = await (await page.request.get('/api/settings/content')).json()
  const { items } = await (await page.request.get('/api/products?limit=48&printable=true')).json()
  const garment = items.find((p: { colors: Array<{ mockups: { BACK?: string } }> }) => p.colors[0]?.mockups.BACK)
  const colour = garment.colors[0]
  // Whatever is on sale today, the page is given one card for it and one for a garment that is not there.
  await page.route('**/api/settings/content', (route) => route.fulfill({ json: { content: { ...content, collections: [
    { id: 'one', show: true, title: { hy: 'Մեկ', en: 'One' }, text: { hy: '', en: '' }, items: [
      { product: garment.slug, color: colour.color, template: 'armenia', side: 'BACK' },
      { product: 'gone', color: 'Black', template: 'armenia', side: 'FRONT' },
    ] },
    { id: 'empty', show: true, title: { hy: 'Դատարկ', en: 'Empty' }, text: { hy: '', en: '' }, items: [{ product: 'gone', color: 'Black', template: '', side: 'FRONT' }] },
  ] } } }))
  await page.goto('/collections')
  await expect(page.getByTestId('themed-collection')).toHaveCount(1)
  const card = page.getByTestId('themed-item')
  await expect(card).toHaveCount(1)
  await expect(card.locator('.template-art')).toBeVisible()
  const price = (await card.locator('.numeric').innerText()).trim()
  await card.click()
  await expect(page).toHaveURL(new RegExp('/studio/' + garment.slug + '$'))
  await expect(page.getByRole('button', { name: /Back/ }).first()).toHaveAttribute('aria-pressed', 'true')
  // The empty front is not charged, so the studio asks what the card promised.
  await expect(page.locator('.studio').getByText(price).filter({ visible: true }).first()).toBeVisible()
})

test('the washing page opens and is linked from a garment', async ({ page }) => {
  const { items } = await (await page.request.get('/api/products')).json()
  await page.goto('/product/' + items[0].slug)
  await page.locator('.pdp__info').getByRole('link', { name: 'How to wash it' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'How to wash it' })).toBeVisible()
  await expect(page.locator('.sf-page ol li')).toHaveCount(4)
})
