import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { useEnglish } from './helpers'

/** The garment in the round: it is dressed, every view button answers, and 2D comes back. */
test('the studio shows the design in 3D and returns to 2D', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/studio/apex-t-shirt?template=birthday')
  await page.getByTestId('mode-3d').click()
  await expect(page.locator('[data-testid="three"][data-ready]')).toBeVisible({ timeout: 30_000 })
  for (const view of ['back', 'left', 'right', 'left-sleeve', 'right-sleeve', 'top', 'front']) await page.getByTestId('view-' + view).click()
  await page.getByTestId('mode-2d').click()
  await expect(page.getByTestId('three')).toHaveCount(0)
  expect(errors).toEqual([])
})

/** «Undo» once lost the picture's address: the piece stayed in the order but was drawn nowhere. */
test('a picture brought back by undo can still be copied, seen and reloaded', async ({ page, request }) => {
  await useEnglish(page)
  const old = await request.get('/api/products/apex-t-shirt')
  await page.goto('/studio/' + (old.ok() ? 'apex-t-shirt' : 'classic-tee'))
  await expect(page.locator('.stage__area')).toBeVisible()
  const art = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="#c33"/></svg>')).png().toBuffer()
  await page.locator('input[type=file]').first().setInputFiles({ name: 'red.png', mimeType: 'image/png', buffer: art })
  await page.getByTestId('place-LEFT_SLEEVE').click()
  await page.getByRole('tab', { name: /my design|layers/i }).click()
  await page.locator('.layer').getByRole('button', { name: /delete/i }).click()
  await expect(page.locator('.layer')).toHaveCount(0)
  await page.getByRole('button', { name: /^undo/i }).click()
  await page.locator('.layer__main').first().click()
  await page.getByTestId('sleeves-both').click()

  const red = () =>
    page.locator('canvas.lower-canvas').first().evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
      const half = [0, 0]
      for (let i = 0; i < data.length; i += 4) if (data[i] > 170 && data[i + 1] < 90 && data[i + 3] > 200) half[(i / 4) % width < width / 2 ? 0 : 1]++
      return half.every((count) => count > 300)
    })
  await expect.poll(red, { timeout: 15_000 }).toBe(true)
  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.locator('.stage__area')).toBeVisible()
  await expect.poll(red, { timeout: 15_000 }).toBe(true)
})
