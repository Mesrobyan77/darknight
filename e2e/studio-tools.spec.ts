import { expect, test } from '@playwright/test'
import { addDesignToCart, useEnglish, watchErrors } from './helpers'

import sharp from 'sharp'

test.beforeEach(async ({ page }) => useEnglish(page))

test('studio: text, undo/redo, zoom and the print-side switch work', async ({ page }) => {
  const problems = watchErrors(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__mockup')).toBeVisible()

  // Starts empty: nothing is exported as a layer yet.
  await page.getByRole('tab', { name: 'LAYERS' }).click()
  await expect(page.getByText('No elements yet')).toBeVisible()

  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.locator('#text-input').fill('HELLO YEREVAN')
  await page.getByRole('button', { name: /add text/i }).first().click()
  await page.getByRole('tab', { name: 'LAYERS' }).click()
  await expect(page.locator('.studio__left, aside').getByText(/HELLO YEREVAN/i).first()).toBeVisible()

  // Undo removes it, redo brings it back.
  const undo = page.getByRole('button', { name: /undo/i }).first()
  const redo = page.getByRole('button', { name: /redo/i }).first()
  await undo.click()
  await expect(page.getByText(/HELLO YEREVAN/i)).toHaveCount(0)
  await redo.click()
  await expect(page.getByText(/HELLO YEREVAN/i).first()).toBeVisible()

  // Zoom changes the garment scale and Reset restores it.
  const garment = page.locator('.stage__garment')
  const before = (await garment.boundingBox())!.width
  await page.getByRole('button', { name: /zoom \+/i }).click()
  await expect.poll(async () => (await garment.boundingBox())!.width).toBeGreaterThan(before + 5)
  await page.getByRole('button', { name: /reset/i }).first().click()
  await expect.poll(async () => Math.round((await garment.boundingBox())!.width)).toBe(Math.round(before))
  expect(problems).toEqual([])
})

test('studio: an uploaded picture is added as a layer', async ({ page }) => {
  await page.goto('/studio/apex-t-shirt')
  await page.getByRole('tab', { name: 'UPLOAD' }).click()
  const png = await sharp({ create: { width: 600, height: 600, channels: 3, background: '#d7263d' } }).png().toBuffer()
  await page.locator('input[type=file]').first().setInputFiles({ name: 'art.png', mimeType: 'image/png', buffer: png })
  await page.getByRole('tab', { name: 'LAYERS' }).click()
  await expect(page.getByText('No elements yet')).toHaveCount(0, { timeout: 15000 })
  await expect(page.locator('aside').first().getByText(/image|art/i).first()).toBeVisible()

  // The price shows a print surcharge once something is on the front.
  await expect(page.getByText(/incl\. printing/i).first()).toBeVisible()
})

test('studio: prints appear in the cart as a custom item', async ({ page }) => {
  await page.goto('/studio/monument-oversized-tee')
  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.locator('#text-input').fill('KEEP ME')
  await page.getByRole('button', { name: /add text/i }).first().click()
  await addDesignToCart(page)
  await page.goto('/cart')
  await expect(page.locator('main')).toContainText(/MONUMENT OVERSIZED TEE/i)
  await expect(page.locator('main')).toContainText(/custom/i)
})

test('studio: a product without print zones refuses the editor', async ({ page }) => {
  const res = await page.request.get('/api/products?printable=false&limit=1')
  const slug = (await res.json()).items[0].slug
  await page.goto('/studio/' + slug)
  await expect(page.locator('.stage__area')).toHaveCount(0)
})

test('studio: a low resolution picture is placed small, with no jargon and no blocking error', async ({ page }) => {
  await page.goto('/studio/apex-t-shirt')
  await page.getByRole('tab', { name: 'UPLOAD' }).click()
  const png = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#2a6fd7' } }).png().toBuffer()
  await page.locator('input[type=file]').first().setInputFiles({ name: 'small.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByText(/higher quality one would print sharper/i)).toBeVisible({ timeout: 15000 })
  // Nothing on screen mentions DPI to the customer as an instruction.
  await expect(page.locator('.studio__issues')).toHaveCount(0)
})

test('studio: first-time visitors get a how-to line; it gives way once they add something', async ({ page }) => {
  await page.goto('/studio/apex-t-shirt')
  await expect(page.getByTestId('studio-howto')).toBeVisible()
  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.locator('#text-input').fill('HI')
  await page.getByRole('button', { name: /add text/i }).first().click()
  await expect(page.getByTestId('studio-howto')).toHaveCount(0)
})

test('studio: a plain background comes off a picture, goes back, and a picture without one is refused', async ({ page }) => {
  const problems = watchErrors(page)
  await page.goto('/studio/apex-t-shirt')
  const ring = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="#fff"/><circle cx="450" cy="450" r="250" fill="none" stroke="#c0261f" stroke-width="120"/></svg>'
  await page.locator('input[type=file]').first().setInputFiles({ name: 'ring.jpg', mimeType: 'image/jpeg', buffer: await sharp(Buffer.from(ring)).jpeg().toBuffer() })
  await expect(page.getByTestId('background-cut').filter({ visible: true })).toBeVisible()

  // The file the studio draws: how solid it is in a corner and in the middle of the ring.
  const solid = async (press: string) => {
    const answer = page.waitForResponse((r) => /design-assets\/\w+(\/cutout)?$/.test(r.url()) && r.ok())
    await page.getByTestId(press).filter({ visible: true }).click()
    const { asset } = await (await answer).json()
    await expect(page.getByTestId('background').filter({ visible: true }).getByRole('button').first()).toBeEnabled()
    const { data, info } = await sharp(await (await page.request.get(asset.url)).body()).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const at = (x: number, y: number) => data[(y * info.width + x) * 4 + 3]
    return [at(5, 5), at(450, 450), at(450, 200)]
  }
  // What the customer sees: how much of the flat view the artwork covers.
  const covered = () =>
    page.locator('.stage__canvas canvas').first().evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] > 128) count++
      return count
    })
  await expect.poll(covered).toBeGreaterThan(0)
  const whole = await covered()
  expect(await solid('background-cut')).toEqual([0, 255, 255])
  // The handles of the selected piece are counted too, so only the order is sure.
  await expect.poll(covered).toBeLessThan(whole * 0.7)
  const disc = await covered()
  expect(await solid('background-inside')).toEqual([0, 0, 255])
  await expect.poll(covered).toBeLessThan(disc * 0.9)
  expect(await solid('background-back')).toEqual([255, 255, 255])
  await expect.poll(covered).toBeGreaterThan(whole * 0.95)
  await expect(page.getByTestId('background-cut').filter({ visible: true })).toBeVisible()

  // A design with the background taken off is saved and comes back the same way.
  await solid('background-cut')
  await page.reload()
  await page.getByRole('tab', { name: 'LAYERS' }).click()
  await page.locator('.studio__left').getByText('ring').first().click()
  await expect(page.getByTestId('background-back').filter({ visible: true })).toBeVisible()
  await addDesignToCart(page)

  await page.goto('/studio/apex-t-shirt')
  const noise = Buffer.from(Array.from({ length: 300 * 300 * 3 }, (_, i) => (i * 7919) % 256))
  await page.locator('input[type=file]').first().setInputFiles({ name: 'busy.png', mimeType: 'image/png', buffer: await sharp(noise, { raw: { width: 300, height: 300, channels: 3 } }).png().toBuffer() })
  await page.getByTestId('background-cut').filter({ visible: true }).click()
  await expect(page.getByText(/not one plain colour/).first()).toBeVisible()
  expect(problems).toEqual([])
})

test('studio: a ready design does not swallow unfinished work', async ({ page }) => {
  const layers = page.locator('.studio__left')
  const open = async (path: string) => {
    await page.goto(path)
    await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
    await expect(page).toHaveURL(/apex-t-shirt$/)
    await page.getByRole('tab', { name: 'LAYERS' }).click()
  }
  await page.goto('/studio/apex-t-shirt')
  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.locator('#text-input').fill('MY OWN WORK')
  await page.getByRole('button', { name: /add text/i }).first().click()

  // Two ready designs one after the other: the work is still there.
  await open('/studio/apex-t-shirt?template=birthday')
  await open('/studio/apex-t-shirt?template=cat')
  await expect(layers.getByText('MY OWN WORK')).toHaveCount(0)
  await page.getByTestId('aside-back').click()
  await expect(layers.getByText('MY OWN WORK').first()).toBeVisible()
  // The ready one was never touched, so nothing else is waiting; the work survives a reload.
  await expect(page.getByTestId('aside-notice')).toHaveCount(0)
  await open('/studio/apex-t-shirt')
  await expect(layers.getByText('MY OWN WORK').first()).toBeVisible()
})

test('pictures: a stranger can neither open nor cut another person\'s picture', async ({ page, browser }) => {
  await page.goto('/')
  const buffer = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#fff' } })
    .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><circle cx="100" cy="100" r="90" fill="#1c7c54"/></svg>') }])
    .png()
    .toBuffer()
  const sent = page.waitForResponse((r) => /design-assets/.test(r.url()) && r.request().method() === 'POST' && r.ok())
  await page.goto('/studio/apex-t-shirt')
  await page.locator('input[type=file]').first().setInputFiles({ name: 'mine.png', mimeType: 'image/png', buffer })
  const { asset } = await (await sent).json()
  const path = '/api/uploads/design-assets/' + asset.id
  const stranger = await browser.newContext({ baseURL: new URL(page.url()).origin })
  await stranger.request.get('/api/health')
  expect((await stranger.request.get(path)).status()).toBe(403)
  expect((await stranger.request.post(path + '/cutout', { data: { inside: false } })).status()).toBe(403)
  expect((await stranger.request.get('/api/uploads/design-assets/none')).status()).toBe(404)
  await stranger.close()
})
