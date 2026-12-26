import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { ADMIN_EMAIL, ADMIN_PASSWORD, useEnglish, watchErrors } from './helpers'


/**
 * The promise the shop sells: a picture may sit anywhere on the garment, front and back, at any
 * size, and the file sent to print is exactly what was on screen.
 */
const picture = (color: string) =>
  sharp({ create: { width: 1600, height: 1600, channels: 3, background: color } })
    .composite([{ input: { create: { width: 800, height: 800, channels: 3, background: '#ffb347' } }, left: 0, top: 0 }])
    .png()
    .toBuffer()

test('a picture across the sleeve and hem, another on the back, both reach the print files', async ({ page }) => {
  test.setTimeout(150_000)
  const problems = watchErrors(page)
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__area')).toBeVisible()

  const upload = async (color: string) => {
    await page.getByRole('tab', { name: 'UPLOAD' }).click()
    await page.locator('input[type=file]').first().setInputFiles({ name: 'art.png', mimeType: 'image/png', buffer: await picture(color) })
    await expect(page.locator('.side-switch [aria-pressed=true]')).toHaveAttribute('data-has-art', 'true', { timeout: 20_000 })
  }
  await upload('#1c7c54')

  const garment = (await page.locator('.stage__garment').boundingBox())!
  const at = (x: number, y: number) => [garment.x + garment.width * x, garment.y + garment.height * y] as const
  const drag = async (from: readonly [number, number], to: readonly [number, number]) => {
    await page.mouse.move(...from)
    await page.mouse.down()
    await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 6 })
    await page.mouse.move(...to, { steps: 6 })
    await page.mouse.up()
  }
  // From the chest down to the bottom left, over the sleeve and past the side seam.
  await drag(at(0.478, 0.49), at(0.36, 0.72))

  await page.locator('.side-switch button').nth(1).click()
  await expect(page.locator('.stage__mockup')).toHaveAttribute('src', /base-tee-white-back/)
  await upload('#2a6fd7')

  await page.locator('.side-switch button').nth(0).click()
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  const review = page.getByTestId('review-dialog')
  await expect(review.getByTestId('review-preview')).toBeVisible({ timeout: 20_000 })
  await expect(review.getByTestId('review-preview-back')).toBeVisible()
  const src = (await review.getByTestId('review-preview').getAttribute('src'))!
  await review.locator('.filters__size:enabled').first().click()
  await review.getByTestId('review-confirm').click()
  await expect(page).toHaveURL(/\/cart$/, { timeout: 30_000 })

  // The preview is cut to the cloth: beside the body, below the sleeve, there is no ink.
  const preview = sharp(Buffer.from(await page.evaluate(async (url) => [...new Uint8Array(await (await fetch(url)).arrayBuffer())], src)))
  const { data, info } = await preview.removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const pixel = (x: number, y: number) => {
    const i = (Math.round(y * info.height) * info.width + Math.round(x * info.width)) * info.channels
    return [data[i], data[i + 1], data[i + 2]]
  }
  const coloured = ([r, , b]: number[]) => Math.abs(r - b) > 45
  expect(coloured(pixel(0.33, 0.66))).toBe(true) // orange quarter, on the body
  expect(coloured(pixel(0.265, 0.7))).toBe(false) // same picture, but there is no cloth here

  const cart = (await (await page.request.get('/api/cart')).json()) as { items: Array<{ designId: string }> }
  const design = (await (await page.request.get('/api/designs/' + cart.items[0].designId)).json()).design
  const order = await page.request.post('/api/orders', {
    data: {
      customer: { firstName: 'Test', lastName: 'Customer', phone: '077123456' },
      delivery: { method: 'YEREVAN', city: 'Երևան', street: 'Աբովյան', building: '12' },
      paymentProvider: 'CASH',
    },
  })
  expect(order.status(), await order.text()).toBe(201)
  const { orderNumber } = (await order.json()).order

  const login = await page.request.post('/api/auth/admin/login', { data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
  const headers = { Authorization: 'Bearer ' + (await login.json()).accessToken }
  const orders = (await (await page.request.get('/api/admin/orders', { headers })).json()).items
  const id = orders.find((o: { orderNumber: string }) => o.orderNumber === orderNumber).id
  type Job = { id: string; side: string; requestedFormat: string; status: string; widthMm: number; heightMm: number; error?: string }
  let jobs: Job[] = []
  await expect
    .poll(
      async () => {
        jobs = (await (await page.request.get('/api/admin/orders/' + id, { headers })).json()).exports
        return jobs.length > 0 && jobs.every((j) => j.status === 'COMPLETED' || j.status === 'FAILED')
      },
      { timeout: 60_000 },
    )
    .toBe(true)
  expect(jobs.filter((j) => j.status === 'FAILED')).toEqual([])

  for (const [side, key] of [['FRONT', 'front'], ['BACK', 'back']] as const) {
    const png = jobs.find((j) => j.side === side && j.requestedFormat === 'PNG')!
    const pdf = jobs.find((j) => j.side === side && j.requestedFormat === 'PDF')!
    const canvas = design.canvas[key]
    const object = canvas.objects[0]
    const mm = 25.4 / 300
    // The part of the picture that lies on the garment, in millimetres.
    const visible = Math.min(canvas.width, object.x + object.width * object.scaleX) - Math.max(0, object.x)
    expect(Math.abs(png.widthMm - visible * mm)).toBeLessThan(1)

    const file = await page.request.get('/api/admin/production/exports/' + png.id + '/download', { headers })
    const meta = await sharp(await file.body()).metadata()
    expect(Math.abs((meta.width! / meta.density!) * 25.4 - png.widthMm)).toBeLessThan(1.5)
    // The PDF keeps the whole garment, so the printer sees where the picture goes.
    expect(Math.abs(pdf.widthMm - canvas.width * mm)).toBeLessThan(1)
  }
  expect(problems).toEqual([])
})

test('one design in several sizes becomes one line per size', async ({ page }) => {
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await page.getByRole('tab', { name: 'READY' }).click()
  await page.getByTestId('template-jersey').click()
  await expect(page.getByText(/incl\. printing/i).first()).toBeVisible()
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  const review = page.getByTestId('review-dialog')
  await review.getByTestId('several-sizes').click()
  await expect(review.getByTestId('review-confirm')).toBeDisabled()
  const rows = review.getByTestId('size-counts').locator('li:not([data-off])')
  await rows.nth(0).getByRole('button').last().click()
  await rows.nth(1).getByRole('button').last().click()
  await rows.nth(1).getByRole('button').last().click()
  await review.getByTestId('review-confirm').click()
  await expect(page).toHaveURL(/\/cart$/, { timeout: 30_000 })
  await expect(page.locator('.cart-line')).toHaveCount(2)
})

test('the garment can be changed and the artwork stays', async ({ page }) => {
  await useEnglish(page)
  await page.goto('/studio')
  await expect(page.getByTestId('garment-choice').first()).toBeVisible()
  await page.locator('[data-testid=garment-choice][href="/studio/apex-t-shirt"]').click()
  await page.getByRole('tab', { name: 'GRAPHICS' }).click()
  await page.getByTestId('art-grid').getByRole('button', { name: 'Pomegranate', exact: true }).click()
  await page.getByText('Change the garment').first().click()
  await page.locator('[data-testid=garment-choice][href="/studio/onslaught-hoodie"]').first().click()
  await expect(page.locator('.stage__mockup')).toHaveAttribute('src', /base-hoodie-mocha-front/)
  await expect(page.getByText(/incl\. printing/i).first()).toBeVisible()
})

