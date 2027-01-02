import { expect, type Page } from '@playwright/test'

export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@darknight.am'
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'Darknight2026!'

/** English UI, so assertions do not depend on Armenian copy. */
export async function useEnglish(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('dn.locale', 'en')
  })
}

export async function adminLogin(page: Page) {
  await useEnglish(page)
  await page.goto('/admin/login')
  await page.getByPlaceholder('EMAIL').fill(ADMIN_EMAIL)
  await page.getByPlaceholder('PASSWORD').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: /SIGN IN/ }).click()
  await expect(page).toHaveURL(/\/admin$/)
}

/** Fails the test on any uncaught page error or 5xx API response. */
export function watchErrors(page: Page): string[] {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message))
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 500) problems.push(r.status() + ' ' + r.url())
  })
  return problems
}

/** Opens the last-look dialog, picks the first size in stock and adds the design to the cart. */
export async function addDesignToCart(page: Page) {
  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  const dialog = page.getByTestId('review-dialog')
  await expect(dialog.getByTestId('review-confirm')).toBeDisabled()
  await dialog.locator('.filters__size:enabled').first().click()
  await dialog.getByTestId('review-confirm').click()
  // The message leaves by itself after a few seconds; the cart with the design in it stays.
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.getByText('Custom design').first()).toBeVisible()
}

/** On a busy computer a piece is in the design before it is on the canvas, and a drag begun then takes hold of nothing. */
export const drawn = (page: Page) =>
  expect
    .poll(() =>
      page.locator('canvas.lower-canvas').evaluate((c: HTMLCanvasElement) => {
        const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
        for (let i = 3; i < data.length; i += 4) if (data[i] > 127) return true
        return false
      }),
    )
    .toBe(true)
