import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { adminLogin, useEnglish, watchErrors } from './helpers'

/* One login for the whole file: the credential endpoints are rate limited by design. */
test.describe.configure({ mode: 'serial' })
let admin: Page
test.beforeAll(async ({ browser }) => {
  admin = await browser.newPage()
  await adminLogin(admin)
})
test.afterAll(async () => admin.close())

test('every admin page loads without errors', async () => {
  const page = admin
  const problems = watchErrors(page)
  for (const route of ['', '/orders', '/products', '/categories', '/inventory', '/production', '/designs', '/customers', '/analytics', '/content', '/settings', '/users']) {
    await page.goto('/admin' + route)
    await expect(page.locator('main, .admin__main').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/something went wrong|could not load/i)).toHaveCount(0)
  }
  expect(problems).toEqual([])
})

test('admin edits storefront content and it appears on the site', async ({ browser }) => {
  const page = admin
  await page.goto('/admin/content')
  const marker = 'E2E announcement ' + Date.now()
  const field = page.getByLabel('Text (EN)').first()
  const original = await field.inputValue()
  await field.fill(marker)
  await page.getByTestId('content-save').click()
  await expect(page.getByText('Saved')).toBeVisible()

  const visitor = await browser.newPage()
  await useEnglish(visitor)
  await visitor.goto('/')
  await expect(visitor.getByTestId('announcement')).toContainText(marker)
  await visitor.close()

  // Put the original announcement back.
  await field.fill(original)
  await page.getByTestId('content-save').click()
  await expect(page.getByText('Saved').first()).toBeVisible()
})

test('admin creates a page and it is served at /p/<slug>', async ({ browser }) => {
  const page = admin
  await page.goto('/admin/content')
  await page.getByTestId('page-add').click()
  const pages = page.locator('[data-testid^="page-"]').filter({ hasText: 'Slug' })
  const row = pages.last()
  const slug = 'e2e-' + Date.now()
  await row.getByLabel(/Slug/).fill(slug)
  await row.getByLabel('Title (EN)').fill('E2E Page')
  await row.getByLabel(/Body.*\(EN\)/).fill('## Hello\n\n- one\n- two')
  await row.getByLabel('Published').check()
  await page.getByTestId('content-save').click()
  await expect(page.getByText('Saved')).toBeVisible()

  const visitor = await browser.newPage()
  await useEnglish(visitor)
  await visitor.goto('/p/' + slug)
  await expect(visitor.getByRole('heading', { name: 'E2E Page' })).toBeVisible()
  await expect(visitor.locator('.sf-page li')).toHaveCount(2)
  await visitor.close()

  // Clean up: remove the page again.
  await page.goto('/admin/content')
  const mine = page.locator('[data-testid^="page-"]').filter({ has: page.locator('input[value="' + slug + '"]') })
  await mine.getByRole('button', { name: 'REMOVE' }).click()
  await page.getByTestId('content-save').click()
  await expect(page.getByText('Saved')).toBeVisible()
})

test('admin uploads a hero image', async () => {
  const page = admin
  await page.goto('/admin/content')
  const input = page.getByTestId('hero-0').getByTestId('image-file')
  await input.setInputFiles(path.resolve('server/assets/bases/tee-white-front.jpg'))
  await expect(page.getByTestId('hero-0').locator('input[aria-label$="URL"]')).toHaveValue(/\/uploads\/photos\/site-.*\.jpg/)
})

test('admin switches off the back print zone and the studio hides it', async ({ browser }) => {
  const page = admin
  const problems = watchErrors(page)

  // A printable product that has both sides enabled: the oversized/tee/hoodie seeds.
  const slug = 'onslaught-hoodie'
  const res = await page.request.get('/api/products/' + slug)
  const id = (await res.json()).product.id as string
  await page.goto('/admin/products/' + id)
  await expect(page.getByTestId('studio-photos')).toBeVisible()
  const back = page.getByTestId('side-BACK')
  const was = await back.isChecked()

  await back.uncheck()
  await page.locator('button[type=submit]').first().click()
  await expect(page.getByText('Saved').first()).toBeVisible()

  const visitor = await browser.newPage()
  await useEnglish(visitor)
  await visitor.goto('/studio/' + slug)
  await expect(visitor.locator('.side-switch button', { hasText: /back/i })).toHaveCount(0)

  // Restore the original setting.
  if (was) {
    await back.check()
    await page.locator('button[type=submit]').first().click()
    await expect(page.getByText('Saved').first()).toBeVisible()
  }
  await visitor.close()
  expect(problems).toEqual([])
})
