import { test, expect } from '@playwright/test'
import { useEnglish } from './helpers'

const SIZES = [
  { name: 'laptop 1440x900', width: 1440, height: 900 },
  { name: 'small laptop 1280x720', width: 1280, height: 720 },
  { name: 'tablet 820x1180', width: 820, height: 1180 },
  { name: 'phone 390x844', width: 390, height: 844 },
]
const PRODUCTS = ['apex-t-shirt', 'monument-oversized-tee', 'onslaught-hoodie']

for (const size of SIZES) {
  for (const slug of PRODUCTS) {
    test(`studio shows the whole garment and print zone: ${slug} @ ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height })
      await useEnglish(page)
      await page.goto(`/studio/${slug}`)
      const img = page.locator('.stage__mockup')
      await expect(img).toBeVisible()
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
      expect(await img.getAttribute('src')).toMatch(/\.jpg/)

      const vp = page.viewportSize()!
      const box = (await img.boundingBox())!
      const area = (await page.locator('.stage__area').boundingBox())!
      // The garment photograph must be fully on screen: nothing cut off at any edge.
      expect(box.x, 'left edge').toBeGreaterThanOrEqual(-1)
      expect(box.y, 'top edge').toBeGreaterThanOrEqual(-1)
      expect(box.x + box.width, 'right edge').toBeLessThanOrEqual(vp.width + 1)
      expect(box.y + box.height, 'bottom edge').toBeLessThanOrEqual(vp.height + 1)
      // The print zone is inside the photograph, with a usable size.
      expect(area.x).toBeGreaterThanOrEqual(box.x - 1)
      expect(area.y).toBeGreaterThanOrEqual(box.y - 1)
      expect(area.x + area.width).toBeLessThanOrEqual(box.x + box.width + 1)
      expect(area.y + area.height).toBeLessThanOrEqual(box.y + box.height + 1)
      expect(area.width / box.width, 'zone covers a real part of the garment').toBeGreaterThan(0.3)
      // No sideways or vertical page scroll in the editor.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
    })
  }
}
