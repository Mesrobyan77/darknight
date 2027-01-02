import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { ADMIN_EMAIL, ADMIN_PASSWORD, drawn, useEnglish, watchErrors } from './helpers'

/* Artwork cut by the edge of the garment: the customer sees it and decides whether it carries on. */

const start = async (page: Page) => {
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__area')).toBeVisible()
  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.getByRole('button', { name: 'THE NIGHT IS OURS' }).click()
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
}
const drag = async (page: Page, from: [number, number], to: [number, number]) => {
  await drawn(page)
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

/** A picture red on its left half and blue on its right, put on the shirt at this share of its range of sizes. */
const picture = async (page: Page, size: number) => {
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__area')).toBeVisible()
  const blue = await sharp({ create: { width: 1200, height: 2400, channels: 3, background: '#1d3fd1' } }).png().toBuffer()
  const buffer = await sharp({ create: { width: 2400, height: 2400, channels: 3, background: '#d1261d' } }).composite([{ input: blue, left: 1200, top: 0 }]).png().toBuffer()
  await page.getByTestId('artwork-input').first().setInputFiles({ name: 'halves.png', mimeType: 'image/png', buffer })
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
  await page.waitForTimeout(500)
  await page.locator('.studio__right input[type=range]').nth(1).evaluate((el: HTMLInputElement, share) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(+el.min + (+el.max - +el.min) * share))
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, size)
}
/** Red, blue or cloth at these places of the print area. */
const colours = async (image: Buffer, places: Array<[number, number]>) => {
  const { data, info } = await sharp(image).flatten({ background: '#fff' }).raw().toBuffer({ resolveWithObject: true })
  return places.map(([x, y]) => {
    const i = (Math.round(y * info.height) * info.width + Math.round(x * info.width)) * info.channels
    return data[i] - data[i + 2] > 80 ? 'red' : data[i + 2] - data[i] > 80 ? 'blue' : 'cloth'
  })
}
const onScreen = async (page: Page) => page.screenshot({ clip: (await page.locator('.stage__area').boundingBox())! })
const BODY: Array<[number, number]> = [[0.36, 0.6], [0.66, 0.6]]

test('a picture over the whole garment is whole on the back too, and mirrored it prints as shown', async ({ page }) => {
  await picture(page, 1)
  await page.getByTestId('wrap-start').click()
  const ways = page.getByTestId('wrap-ways')
  await expect(ways.getByRole('button', { name: 'All of it' })).toHaveAttribute('aria-pressed', 'true')
  await expect(ways.getByRole('button', { name: 'Carried on' })).toHaveCount(0)
  await page.waitForTimeout(900)
  expect(await colours(await onScreen(page), BODY)).toEqual(['red', 'blue'])

  await ways.getByRole('button', { name: 'Mirrored' }).click()
  await page.waitForTimeout(500)
  expect(await colours(await onScreen(page), BODY)).toEqual(['blue', 'red'])
  await ways.getByTestId('wrap-settled').click()
  await expect(ways).toHaveCount(0)

  const saved = page.waitForResponse((r) => r.url().includes('/api/designs') && r.request().method() === 'POST' && r.ok())
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  const review = page.getByTestId('review-dialog')
  await review.locator('.filters__size:enabled').first().click()
  await review.getByTestId('review-confirm').click()
  const body = await (await saved).json()
  const { accessToken } = await (await page.request.post('/api/auth/admin/login', { data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json()
  const file = await page.request.get('/api/admin/designs/' + (body.design ?? body).id + '/export?format=PNG&side=BACK', { headers: { authorization: 'Bearer ' + accessToken } })
  expect(file.ok()).toBe(true)
  expect(await colours(await file.body(), BODY)).toEqual(['blue', 'red'])
})

test('a picture past one side loses nothing at the back, and follows the front', async ({ page }) => {
  await picture(page, 0.5)
  await drag(page, [0.478, 0.49], [0.62, 0.5])
  await page.getByTestId('wrap-start').click()
  await expect(page.getByTestId('wrap-ways').getByRole('button', { name: 'Carried on' })).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(900)
  // The blue half goes round the seam on to the body of the back; the far side stays bare.
  expect(await colours(await onScreen(page), BODY)).toEqual(['blue', 'cloth'])
  const edge: Array<[number, number]> = [[0.5, 0.6]]
  expect(await colours(await onScreen(page), edge)).toEqual(['blue'])
  await expect(page.locator('.stage__ghost')).toHaveCount(0)

  await page.locator('.side-switch button').nth(0).click()
  await page.waitForTimeout(900)
  await drag(page, [0.62, 0.5], [0.478, 0.49])
  await page.locator('.side-switch button').nth(1).click()
  await page.waitForTimeout(900)
  expect(await colours(await onScreen(page), edge)).toEqual(['cloth'])
})

test('losing the outline of the garment never leaves a picture hanging in the air', async ({ page }) => {
  // The first tries for each outline fail, as they do on a poor connection.
  await page.addInitScript(() => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!
    const tries: Record<string, number> = {}
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...src,
      set(value: string) {
        const url = String(value)
        const lost = url.includes('/masks/') && (tries[url] = (tries[url] ?? 0) + 1) <= 2
        src.set!.call(this, lost ? 'data:image/png;base64,lost' : value)
      },
    })
  })
  await picture(page, 1)
  // The corner of the print area is wall, not cloth.
  const wall: Array<[number, number]> = [[0.03, 0.9], [0.97, 0.9]]
  await page.getByTestId('wrap-start').click()
  await page.waitForTimeout(1500)
  for (const side of [1, 0]) {
    await page.locator('.side-switch button').nth(side).click()
    await page.waitForTimeout(900)
    const seen = await colours(await onScreen(page), [...BODY, ...wall])
    expect(seen).toEqual(['red', 'blue', 'cloth', 'cloth'])
  }
})
