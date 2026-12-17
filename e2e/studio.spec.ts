import { expect, test } from '@playwright/test'
import { useEnglish, watchErrors } from './helpers'

test.beforeEach(async ({ page }) => useEnglish(page))

test('studio uses a real garment photo, prints text and adds to cart', async ({ page }) => {
  const problems = watchErrors(page)
  await page.goto('/shop?printable=true')
  const href = await page.locator('.card a').first().getAttribute('href')
  const slug = href!.split('/').pop()
  await page.goto('/studio/' + slug)

  const photo = page.locator('.stage__mockup')
  await expect(photo).toBeVisible()
  expect(await photo.getAttribute('src')).toMatch(/\.jpg$/) // a photograph, never an SVG
  await expect(page.locator('.stage__area')).toBeVisible()

  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.locator('#text-input').fill('DARKNIGHT')
  await page.getByRole('button', { name: /add text/i }).first().click()

  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  await expect(page.getByText('Added to cart').first()).toBeVisible()
  await page.goto('/cart')
  await expect(page.locator('main')).toContainText(/custom/i)
  await expect(page.locator('main')).not.toContainText('Your cart is empty')
  await page.goto('/checkout')
  await expect(page.locator('main form, main input').first()).toBeVisible()
  expect(problems).toEqual([])
})

test('leaving the studio with unsaved changes asks in-page, never with a browser dialog', async ({ page }) => {
  let native = 0
  page.on('dialog', async (d) => { native++; await d.dismiss() })
  await page.goto('/studio/onslaught-hoodie')
  await page.getByRole('tab', { name: 'TEXT' }).click()
  await page.locator('#text-input').fill('LEAVE')
  await page.getByRole('button', { name: /add text/i }).first().click()
  await page.getByRole('link', { name: /exit/i }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.getByRole('button', { name: 'Stay' }).click()
  await expect(page).toHaveURL(/\/studio\//)
  await page.getByRole('link', { name: /exit/i }).click()
  await page.getByTestId('confirm-ok').click()
  await expect(page).toHaveURL(/\/product\/onslaught-hoodie/)
  expect(native).toBe(0)
})
