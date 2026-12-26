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
  await expect(page).toHaveURL(/\/studio\/apex-t-shirt$/)
  // The drawing and the word arrive as two separate, editable pieces.
  await page.getByRole('tab', { name: 'Layers' }).click()
  await expect(page.locator('.studio__left').getByText('Ani 25').first()).toBeVisible()
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
})

test('home: a ready design opens in the studio already on the shirt', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('ready-design').first().click()
  await expect(page).toHaveURL(/\/studio\/apex-t-shirt$/)
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
})

test('home: photo cards managed in the admin link to the shop', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('hero-card')).toHaveCount(2)
  await page.getByTestId('hero-card').first().click()
  await expect(page).toHaveURL(/\/shop\//)
})

test('shop: audience tabs and printable filter narrow the catalogue', async ({ page }) => {
  await page.goto('/shop')
  await expect(page.locator('.card').first()).toBeVisible()
  const all = await page.locator('.card').count()
  await page.getByTestId('audience-tabs').getByText('Kids').click()
  await expect(page).toHaveURL(/audience=KIDS/)
  await page.getByTestId('audience-tabs').getByText('Printable').click()
  await expect(page).toHaveURL(/printable=true/)
  await page.waitForLoadState('networkidle')
  expect(await page.locator('.card').count()).toBeLessThanOrEqual(all)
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
