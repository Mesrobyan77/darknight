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
