import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { watchErrors } from './helpers'

/** What an Armenian customer on a phone actually meets, with real taps throughout. */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const inside = async (page: import('@playwright/test').Page, selector: string) => {
  const box = (await page.locator(selector).first().boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390)
}

test('phone, Armenian: text to cart, then edit without a duplicate', async ({ page }) => {
  await page.goto('/studio/apex-t-shirt')
  await expect(page.getByTestId('studio-howto')).toBeVisible()
  await inside(page, '.studio__hint')
  await expect(page.locator('.stage__area-label')).toContainText('Տպիր ուր ուզես')
  await expect(page.locator('.side-switch button')).toHaveCount(2) // front and back

  const dock = page.locator('.dock button')
  await dock.nth(1).tap()
  await expect(page.locator('.sheet')).toBeVisible()
  await expect(page.locator('.sheet')).not.toContainText('Ctrl')
  await page.keyboard.press('Escape')
  await expect(page.locator('.sheet')).toHaveCount(0)

  await dock.nth(1).tap()
  await page.locator('.sheet #text-input').fill('Արամ')
  await page.locator('.sheet .btn--primary').tap()
  await expect(page.locator('.sheet')).toHaveCount(0) // out of the way, the shirt is visible
  await inside(page, '.studio__top .btn')

  // Dark ink on a white shirt.
  await dock.nth(5).tap()
  await expect(page.locator('.sheet [aria-label="Սև"]')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.sheet .icon-btn').first().tap()
  await expect(page.locator('.sheet')).toHaveCount(0)

  await page.locator('.studio__purchase-mobile .btn--primary').tap()
  const review = page.getByTestId('review-dialog')
  await expect(review.getByTestId('review-preview')).toBeVisible()
  await expect(review.getByTestId('delivery-prices')).toContainText('14,500') // 13,500 + 1,000, already added up
  await expect(review.getByTestId('review-confirm')).toBeDisabled()
  await review.getByRole('button', { name: 'M', exact: true }).tap()
  await review.getByTestId('review-confirm').tap()
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.locator('.cart-line')).toHaveCount(1)
  await expect(page.locator('.cart-line__spec')).toContainText('M')
  await expect(page.getByTestId('delivery-prices')).toBeVisible()

  // Editing survives a hard reload, keeps the garment and size, and replaces the line.
  await page.locator('.cart-line a[href*="/studio/design/"]').tap()
  await page.reload()
  await expect(page.locator('.studio__title strong')).toHaveText(/apex/i)
  await expect(page.locator('.studio__title span').first()).toContainText('M')
  await page.locator('.studio__purchase-mobile .btn--primary').tap()
  await review.getByTestId('review-confirm').tap()
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.locator('.cart-line')).toHaveCount(1)
})

test('phone: a shape is visible on the shirt and the sheet closes', async ({ page }) => {
  await page.goto('/studio/apex-t-shirt')
  await page.locator('.dock button').nth(3).tap()
  await page.locator('.sheet .element').first().tap()
  await expect(page.locator('.sheet')).toHaveCount(0)
  await page.locator('.dock button').nth(5).tap()
  await expect(page.locator('.sheet [aria-label="Սև"]')).toHaveAttribute('aria-pressed', 'true')
})

test('phone: product photo stays inside its frame and the size carries into the studio', async ({ page }) => {
  await page.goto('/product/apex-t-shirt')
  await expect(page.locator('.pdp__stage img')).toBeVisible()
  const [img, stage] = await Promise.all(
    ['.pdp__stage img', '.pdp__stage'].map(async (s) => (await page.locator(s).boundingBox())!),
  )
  expect(img.x).toBeGreaterThanOrEqual(stage.x - 1)
  expect(img.x + img.width).toBeLessThanOrEqual(stage.x + stage.width + 1)
  // The full price is known before the studio opens: print and delivery included.
  await expect(page.getByTestId('printed-price')).toContainText('13,500')
  await expect(page.getByTestId('printed-price')).toContainText('15,500')
  await page.locator('.pdp__size', { hasText: /^L$/ }).tap()
  await page.locator('a[href*="/studio/apex-t-shirt"]').first().tap()
  await expect(page.locator('.studio__title span').first()).toContainText('L')
})

test('phone, Armenian: own picture to a placed cash order', async ({ page }) => {
  const problems = watchErrors(page)
  const art = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#d94f2b' } }).png().toBuffer()
  await page.goto('/studio/apex-t-shirt')
  await page.locator('.dock button').nth(0).tap()
  await page.locator('.sheet input[type=file]').setInputFiles({ name: 'art.png', mimeType: 'image/png', buffer: art })
  await expect(page.locator('.sheet')).toHaveCount(0, { timeout: 15_000 })
  await page.locator('.studio__purchase-mobile .btn--primary').tap()
  const review = page.getByTestId('review-dialog')
  await expect(review.getByTestId('review-preview')).toBeVisible()
  await review.getByRole('button', { name: 'L', exact: true }).tap()
  await review.getByTestId('review-confirm').tap()
  await expect(page).toHaveURL(/\/cart$/)
  await page.locator('.summary .btn--primary').tap()
  await expect(page).toHaveURL(/\/checkout$/)

  await expect(page.locator('main')).not.toContainText('անհասանելի')

  // Ordering too early points at the first missing field instead of a dead grey button.
  const place = page.getByRole('button', { name: 'ՀԱՍՏԱՏԵԼ ՊԱՏՎԵՐԸ' })
  await place.tap()
  const firstName = page.locator('input[autocomplete="given-name"]')
  await expect(firstName).toBeFocused()
  await expect(firstName).toBeInViewport()
  await expect(page.locator('form .field__error').first()).toBeVisible()

  await firstName.fill('Թեստ')
  await page.locator('input[autocomplete="family-name"]').fill('Թեստյան')
  await page.locator('input[type=tel]').fill('077123456')
  // No email: the shop calls to confirm.
  await page.locator('.field', { hasText: /^Փողոց/ }).locator('input').fill('Աբովյան')
  await page.locator('.field', { hasText: /^Շենք/ }).locator('input').fill('1')
  await place.tap()
  await expect(page).toHaveURL(/\/checkout\/complete/)
  await expect(page.locator('main')).toContainText('Պատվերն ընդունված է')
  await page.goto('/track/' + new URL(page.url()).searchParams.get('token'))
  await expect(page.locator('main')).toContainText(/apex/i)
  expect(problems).toEqual([])
})

test('the phone menu opens, closes by its button and by Escape', async ({ page }) => {
  await page.goto('/')
  for (const close of [() => page.locator('#main-menu').getByRole('button', { name: 'Փակել' }).click(), () => page.keyboard.press('Escape')]) {
    await page.getByRole('button', { name: 'Մենյու' }).click()
    await expect(page.locator('#main-menu')).toBeVisible()
    await close()
    await expect(page.locator('#main-menu')).toHaveCount(0)
  }
})
