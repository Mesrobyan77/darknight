import { expect, test } from '@playwright/test'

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
