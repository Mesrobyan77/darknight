import { expect, test } from '@playwright/test'
import { adminLogin } from './helpers'

/**
 * Nothing may be cut off at the right edge of a phone. The page hides sideways overflow, so
 * scrollWidth always looks fine: every visible element is measured instead. Strips that
 * scroll on purpose and drawn background patterns are skipped.
 */
test.use({ viewport: { width: 390, height: 844 } })

const PAGES = [
  '/', '/shop', '/shop/hoodies', '/product/apex-t-shirt', '/product/ridge-hooded-puffer', '/collections',
  '/story', '/track', '/login', '/register', '/p/how-to-order', '/cart', '/checkout', '/nope', '/studio/apex-t-shirt',
]

for (const path of PAGES) {
  test('fits a phone: ' + path, async ({ page }) => {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
    await expect(page.locator('main, .studio').first()).toBeVisible() // a blank page must not pass
    const cut = await page.evaluate(() => {
      const scrolls = (el: Element | null): boolean => {
        for (let e = el; e && e !== document.body; e = e.parentElement) {
          const s = getComputedStyle(e)
          if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth) return true
          if (s.position === 'fixed' || s.visibility === 'hidden') return true
        }
        return false
      }
      return [...document.querySelectorAll('main *, .studio *')]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return r.width > 1 && r.height > 1 && (r.right > innerWidth + 1 || r.left < -1) && !scrolls(el) && !el.closest('svg')
        })
        .slice(0, 5)
        .map((el) => el.tagName + '.' + String((el as HTMLElement).className?.toString() ?? '').slice(0, 50) + ' ' + Math.round(el.getBoundingClientRect().right))
    })
    expect(cut).toEqual([])
  })
}

for (const width of [390, 876]) {
  test('the admin menu opens above its shade and every line of it can be pressed at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await adminLogin(page)
    const links = page.locator('.admin__rail a[href^="/admin"]')
    await expect.poll(() => links.count()).toBeGreaterThan(8) // they appear once the rights are known
    const count = await links.count()
    for (let i = 0; i < count; i++) {
      await page.locator('.admin__menu-btn').click()
      const href = (await links.nth(i).getAttribute('href'))!
      await links.nth(i).click({ timeout: 5000 })
      await expect(page).toHaveURL(new RegExp(href + '$'))
      await expect(page.locator('.sheet-backdrop')).toHaveCount(0)
    }
    await page.locator('.admin__menu-btn').click()
    await page.locator('.admin__rail-close').click()
    await expect(page.locator('.sheet-backdrop')).toHaveCount(0)
  })
}

for (const width of [320, 390]) {
  test('the studio header keeps every control whole at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/studio/apex-t-shirt?template=birthday')
    await expect(page.locator('.studio__top').getByRole('button', { name: 'Պահպանել' })).toBeVisible()
    for (const box of await page.locator('.studio__top a, .studio__top button').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()))) {
      expect(box.width).toBeGreaterThanOrEqual(32)
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(width)
    }
  })
}

for (const locale of ['hy', 'en']) {
  for (const width of [320, 360, 390]) {
    test('every tool of the studio is on the screen at ' + width + ' in ' + locale, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('dn.locale', l), locale)
      await page.setViewportSize({ width, height: 730 })
      await page.goto('/studio/apex-t-shirt?template=team')
      const tools = page.locator('.dock button')
      await expect(tools).toHaveCount(6)
      const total = page.locator('.purchase__price strong').filter({ visible: true })
      await expect(total).toContainText(/\d/)
      const words = await tools.evaluateAll((all) => all.map((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getBoundingClientRect().toJSON()
      }))
      words.forEach((box, i) => {
        expect(box.left).toBeGreaterThanOrEqual(i ? words[i - 1].right : 0)
        expect(box.right).toBeLessThanOrEqual(width)
      })
      const price = (await total.boundingBox())!
      const add = (await page.locator('.purchase .btn').filter({ visible: true }).boundingBox())!
      expect(add.x - (price.x + price.width)).toBeGreaterThanOrEqual(6)
      expect(add.x + add.width).toBeLessThanOrEqual(width)
    })
  }
}

test('the first screen of a phone holds the button that goes on', async ({ page }) => {
  await page.goto('/')
  const next = (await page.locator('.hero__actions .btn').first().boundingBox())!
  const bar = (await page.locator('.bottom-nav').boundingBox())!
  expect(next.y + next.height).toBeLessThanOrEqual(bar.y)
})
