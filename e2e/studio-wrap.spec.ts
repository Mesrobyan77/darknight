import { expect, test, type Page } from '@playwright/test'
import { useEnglish, watchErrors } from './helpers'

/* Artwork cut by the edge of the garment: the customer sees it and decides whether it carries on. */

const start = async (page: Page) => {
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__area')).toBeVisible()
  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.getByRole('button', { name: 'DARKNESS IS OURS' }).click()
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
}
const drag = async (page: Page, from: [number, number], to: [number, number]) => {
  const g = (await page.locator('.stage__garment').boundingBox())!
  const at = ([x, y]: [number, number]) => [g.x + g.width * x, g.y + g.height * y] as const
  await page.mouse.move(...at(from))
  await page.mouse.down()
  await page.mouse.move(...at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]), { steps: 6 })
  await page.mouse.move(...at(to), { steps: 6 })
  await page.mouse.up()
}
const total = (page: Page) => page.locator('.studio__right .purchase__price')

for (const way of [
  { name: 'over the shoulder', to: [0.478, 0.268] as [number, number] },
  { name: 'round the side', to: [0.28, 0.62] as [number, number] },
]) {
  test('text cut ' + way.name + ' carries on at the back only if the customer wants it', async ({ page }) => {
    const problems = watchErrors(page)
    await start(page)
    await expect(page.getByTestId('wrap-notice')).toHaveCount(0)
    await expect(total(page)).toContainText('13,500')
    await drag(page, [0.478, 0.49], way.to)

    const notice = page.getByTestId('wrap-notice')
    await expect(notice).toContainText('Carry on on the back?')
    await page.screenshot({ path: test.info().outputPath('front.png') })
    await page.getByTestId('wrap-start').click()
    await expect(page.locator('.side-switch button').nth(1)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.side-switch button').nth(1)).toHaveAttribute('data-has-art', 'true')
    await expect(total(page)).toContainText('16,000')
    await page.waitForTimeout(600)
    await page.screenshot({ path: test.info().outputPath('back.png') })

    // Changed their mind: the back is empty again and is not charged.
    await page.locator('.side-switch button').nth(0).click()
    await page.getByTestId('wrap-stop').click()
    await expect(page.locator('.side-switch button').nth(1)).toHaveAttribute('data-has-art', 'false')
    await expect(total(page)).toContainText('13,500')

    await page.getByTestId('wrap-start').click()
    await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
    const review = page.getByTestId('review-dialog')
    await expect(review.getByTestId('review-preview-back')).toBeVisible()
    await review.locator('.filters__size:enabled').first().click()
    await review.getByTestId('review-confirm').click()
    await expect(page).toHaveURL(/\/cart/)
    expect(problems).toEqual([])
  })
}

test('leaving it cut is respected, and the question returns only after another move', async ({ page }) => {
  await start(page)
  await drag(page, [0.478, 0.49], [0.478, 0.268])
  await page.getByTestId('wrap-leave').click()
  await expect(page.getByTestId('wrap-notice')).toHaveCount(0)
  await page.waitForTimeout(700)
  await expect(page.getByTestId('wrap-notice')).toHaveCount(0)
  await expect(page.locator('.side-switch button').nth(1)).toHaveAttribute('data-has-art', 'false')
  await drag(page, [0.478, 0.268], [0.46, 0.266])
  await expect(page.getByTestId('wrap-notice')).toBeVisible()
})
