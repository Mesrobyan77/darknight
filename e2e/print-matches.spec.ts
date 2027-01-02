import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { ADMIN_EMAIL, ADMIN_PASSWORD, drawn, useEnglish } from './helpers'

/* The print file must hold the same letters, in the same lines and place, as the customer saw. */

const CASES: Array<{ name: string; text?: string; art?: string; garment?: string; size?: number; font?: string; align?: string; spacing?: number }> = [
  { name: 'long text that breaks by itself', text: 'DARKNESS IS OURS', size: 800 },
  { name: 'two Armenian lines', text: 'ԳԻՇԵՐԸ\nՄԵՐՆ Է', size: 600 },
  { name: 'Armenian in a Latin face', text: 'ԱՐԱՄ 10', size: 700, font: 'Anton' },
  { name: 'left aligned serif', text: 'Մնաց և կանք\nsecond line', size: 400, font: 'Noto Serif Armenian', align: 'Left' },
  { name: 'spaced letters', text: 'Երևան', size: 400, font: 'Noto Sans Armenian', spacing: 300 },
  { name: 'a drawing with holes', art: 'Ornament' },
  // Hidden until the owner puts them on sale, so skipped where they are not.
  { name: 'light letters on a black shirt', text: 'ԱՐԱՐԱՏ', size: 700, garment: 'classic-tee' },
  { name: 'a drawing on a black wide shirt', art: 'Pomegranate seeds', garment: 'wide-tee' },
  { name: 'a drawing on a black hoodie', art: 'Cat', garment: 'classic-hoodie' },
]

for (const c of CASES) {
  test(c.name + ' prints as it looks in the studio', async ({ page }) => {
    await useEnglish(page)
    if (c.garment) test.skip(!(await page.request.get('/api/products/' + c.garment)).ok(), 'not on sale here')
    await page.goto('/studio/' + (c.garment ?? 'apex-t-shirt'))
    const area = page.locator('.stage__area')
    await expect(area).toBeVisible()
    await page.getByRole('tab', { name: c.art ? 'Graphics' : 'TEXT' }).click()
    // The picture without art must already show the garment, or the whole photograph counts as art.
    await expect.poll(() => page.locator('.stage__mockup').first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
    await page.waitForTimeout(500)
    const box = (await area.boundingBox())!
    const bare = await page.screenshot({ clip: box })
    if (c.art) await page.getByRole('button', { name: c.art, exact: true }).click()
    else {
      await page.locator('.studio textarea').first().fill(c.text!)
      await page.getByRole('button', { name: 'Add text' }).click()
    }
    const panel = page.locator('.studio__right')
    if (c.font) await panel.locator('select').first().selectOption(c.font)
    if (c.align) await panel.getByRole('button', { name: c.align, exact: true }).click()
    const slide = (index: number, to: number) =>
      panel.locator('input[type=range]').nth(index).evaluate((el, value) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(value))
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
      }, to)
    if (c.size) await slide(0, c.size)
    if (c.spacing) {
      await panel.getByText('More options').click()
      const label = panel.locator('.prop-more input[type=range]').first()
      await label.evaluate((el, value) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(value))
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }, c.spacing)
    }
    // Let go of the text, so its handles are not in the picture.
    const garment = (await page.locator('.stage__garment').boundingBox())!
    await page.mouse.click(garment.x + 20, garment.y + 20)
    await drawn(page)
    await page.waitForTimeout(700)
    const seen = await page.screenshot({ clip: box })

    const saved = page.waitForResponse((r) => r.url().includes('/api/designs') && r.request().method() === 'POST' && r.ok())
    await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
    const review = page.getByTestId('review-dialog')
    await review.locator('.filters__size:enabled').first().click()
    await review.getByTestId('review-confirm').click()
    const body = await (await saved).json()
    const id = (body.design ?? body).id

    const login = await page.request.post('/api/auth/admin/login', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    })
    const { accessToken } = await login.json()
    const file = await page.request.get('/api/admin/designs/' + id + '/export?format=SVG&side=FRONT', { headers: { authorization: 'Bearer ' + accessToken } })
    expect(file.ok()).toBe(true)

    const { width, height } = await sharp(seen).metadata()
    const grey = (picture: Buffer) => sharp(picture).greyscale().raw().toBuffer()
    const [before, after] = await Promise.all([grey(bare), grey(seen)])
    const print = await sharp(await file.body(), { density: 20 }).resize(width, height, { fit: 'fill' }).ensureAlpha().extractChannel(3).raw().toBuffer()
    // Kept for looking at: the print in red over the screen.
    const red = Buffer.alloc(print.length * 4)
    print.forEach((ink, i) => red.set([255, 0, 0, ink * 0.55], i * 4))
    await sharp(seen).composite([{ input: red, raw: { width: width!, height: height!, channels: 4 } }]).png().toFile(test.info().outputPath('overlay.png'))
    const screen = before.map((v, i) => Number(Math.abs(v - after[i]) > 60))
    const paper = print.map((v) => Number(v > 127))
    // How much of one lies on the other, give or take two pixels of rounding.
    const covered = (a: Uint8Array, b: Uint8Array) => {
      let on = 0
      let all = 0
      a.forEach((ink, i) => {
        if (!ink) return
        all++
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (b[i + dy * width! + dx]) return void on++
      })
      expect(all).toBeGreaterThan(300)
      return on / all
    }
    expect(covered(screen, paper)).toBeGreaterThan(0.98)
    expect(covered(paper, screen)).toBeGreaterThan(0.98)
  })
}
