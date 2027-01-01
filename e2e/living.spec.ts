import { expect, test } from '@playwright/test'
import { useEnglish } from './helpers'

test.beforeEach(async ({ page }) => useEnglish(page))

/** The moving parts of the shop: they may delight, but they may never get in the way. */
const PICTURE = 'web/public/cutouts/hoodie-mocha-front.webp'

test('a picture chosen on the home page is on the garment in the studio', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('design-card').first()).toBeVisible()
  await page.getByTestId('hero-picture').setInputFiles(PICTURE)
  await expect(page.getByTestId('tee-picture')).toHaveCount(1)
  await page.getByTestId('tryon-continue').click()
  await expect(page).toHaveURL(/\/studio\/[a-z0-9-]+(\?.*)?$/)
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
  await page.getByRole('tab', { name: 'Layers' }).click()
  await expect(page.locator('.studio__left').getByText('hoodie-mocha-front').first()).toBeVisible()
})

test('going on before the garments have loaded keeps the word and the drawing', async ({ page }) => {
  await page.goto('/studio?art=heart&text=Ani')
  await page.getByTestId('garment-choice').first().click()
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
  await page.getByRole('tab', { name: 'Layers' }).click()
  await expect(page.locator('.studio__left').getByText('Ani').first()).toBeVisible()
})

test('a picture left behind does not land on a ready design', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('design-card').first()).toBeVisible()
  await page.getByTestId('hero-picture').setInputFiles(PICTURE)
  await expect(page.getByTestId('tee-picture')).toHaveCount(1)
  await page.getByTestId('ready-design').first().click()
  await expect(page).toHaveURL(/\/studio\/[a-z0-9-]+(\?.*)?$/)
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
  await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Layers' }).click()
  await expect(page.locator('.studio__left').getByText('hoodie-mocha-front')).toHaveCount(0)
})

test('the shirt becomes cloth, and stays a plain picture for people who asked for less motion', async ({ page, browser }) => {
  await page.goto('/')
  await expect(page.locator('.living')).toHaveAttribute('data-live', 'true')
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: new URL(page.url()).origin })
  const calm = await context.newPage()
  await calm.goto('/')
  await calm.waitForTimeout(3000)
  await expect(calm.locator('.living canvas')).toHaveCount(0)
  await expect(calm.getByTestId('home-hero')).toHaveAttribute('data-look', 'pomegranate')
  await context.close()
})

test('the shirt stops trying designs on once the visitor types', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('tryon-word').fill('Ani')
  const look = (await page.getByTestId('home-hero').getAttribute('data-look'))!
  await page.waitForTimeout(5500)
  await expect(page.locator('.hero .tee text')).toHaveText('Ani')
  await expect(page.getByTestId('home-hero')).toHaveAttribute('data-look', look)
})

test('pulling the rail moves it without opening a design; a click opens one', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const card = page.getByTestId('ready-design').nth(1)
  await card.scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  const box = (await card.boundingBox())!
  await page.mouse.move(box.x + 120, box.y + 150)
  await page.mouse.down()
  await page.mouse.move(box.x - 60, box.y + 150, { steps: 8 })
  await page.mouse.up()
  await expect(page).toHaveURL(/\/$/)
  expect(await page.locator('.ready__row').evaluate((row) => row.scrollLeft)).toBeGreaterThan(50)
  expect(await page.evaluate(() => String(getSelection()))).toBe('')
  await page.waitForTimeout(400)
  await page.getByTestId('ready-design').nth(2).click()
  await expect(page).toHaveURL(/\/studio\//)
})

test('a garment opens from its card, and flies into the bag', async ({ page }) => {
  await page.goto('/shop')
  await page.locator('a.card__media').first().click()
  await expect(page).toHaveURL(/\/product\//)
  await page.locator('.pdp').getByRole('button', { name: /^(S|M|L|XL)$/ }).and(page.locator(':enabled')).first().click()
  await page.getByRole('button', { name: /add to cart/i }).first().click()
  await expect(page.locator('.flyer')).toHaveCount(1)
  await expect(page.locator('.flyer')).toHaveCount(0)
  await expect(page.locator('.header a[href="/cart"] .icon-btn__count')).toHaveText('1')
})
