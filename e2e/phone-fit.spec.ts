import { expect, test } from '@playwright/test'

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
