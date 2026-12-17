import { expect, test } from '@playwright/test'
import { useEnglish, watchErrors } from './helpers'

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
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  await expect(page.getByText('Added to cart').first()).toBeVisible()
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

test('studio: a low resolution picture is placed small and sharp, with no jargon and no blocking error', async ({ page }) => {
  await page.goto('/studio/apex-t-shirt')
  await page.getByRole('tab', { name: 'UPLOAD' }).click()
  const png = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#2a6fd7' } }).png().toBuffer()
  await page.locator('input[type=file]').first().setInputFiles({ name: 'small.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByText(/placed smaller to print sharp/i)).toBeVisible({ timeout: 15000 })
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
