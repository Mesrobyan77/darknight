import { execFileSync } from 'node:child_process'
import { expect as base, test } from '@playwright/test'
import sharp from 'sharp'
import { adminLogin, useEnglish, watchErrors } from './helpers'

const expect = base.configure({ timeout: 20_000 })

/** A garment printed on the front and on both sleeves: from the customer's screen to the ZIP. */
test('art on the front and on both sleeves leaves as separate files of their true size', async ({ page, browser }) => {
  test.setTimeout(150_000)
  const problems = watchErrors(page)
  const art = (w: number, h: number) =>
    sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><circle cx="${w * 0.3}" cy="${h / 2}" r="${h * 0.28}" fill="#c33"/><rect x="${w * 0.6}" width="${w * 0.4}" height="${h}" fill="#1c7c54"/></svg>`)).png().toBuffer()
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__area')).toBeVisible()
  const width = page.getByTestId('size-cm').locator('input').first()
  const height = page.getByTestId('size-cm').locator('input').nth(1)
  const upload = async (name: string, buffer: Buffer) => {
    await page.getByRole('tab', { name: 'UPLOAD' }).click()
    // The piece that was there keeps its panel open until the new one arrives.
    const sent = page.waitForResponse((r) => r.url().includes('/design-assets') && r.request().method() === 'POST' && r.ok())
    await page.locator('input[type=file]').first().setInputFiles({ name, mimeType: 'image/png', buffer })
    await sent
    await expect(width).toBeVisible()
    await page.waitForTimeout(1500)
  }
  const wide = async (cm: string) => {
    await width.fill(cm)
    await width.press('Enter')
  }

  await upload('front.png', await art(3000, 2000))
  await wide('24')
  await expect(height).toHaveValue('16')
  await page.keyboard.press('Escape')

  await upload('sleeve.png', await art(1200, 900))
  await page.getByTestId('place-LEFT_SLEEVE').click()
  await wide('8')
  await expect(height).toHaveValue('6')
  await page.getByTestId('sleeves-both').click()
  // Linked: a new size of one is the size of both, as the files below prove.
  await wide('10')
  await expect(height).toHaveValue('7.5')

  await page.getByRole('button', { name: /ADD TO CART/i }).first().click()
  const review = page.getByTestId('review-dialog')
  await review.locator('.filters__size:enabled').first().click()
  await review.getByTestId('review-confirm').click()
  await expect(page).toHaveURL(/\/cart$/)
  const order = await page.request.post('/api/orders', {
    data: { customer: { firstName: 'Test', lastName: 'Customer', phone: '077123456' }, delivery: { method: 'YEREVAN', city: 'Երևան', street: 'Աբովյան', building: '12' }, paymentProvider: 'CASH' },
  })
  expect(order.status(), await order.text()).toBe(201)
  const number = (await order.json()).order.orderNumber as string

  const admin = await browser.newPage()
  problems.push(...watchErrors(admin))
  await adminLogin(admin)
  await admin.goto('/admin/orders?search=' + number)
  await admin.getByRole('link', { name: new RegExp(number) }).first().click()
  const centre = admin.getByTestId('print-center')
  await expect(centre.getByTestId('print-item')).toHaveCount(1)
  await expect(centre.getByTestId('region-FRONT')).toContainText('24 × 16')
  await expect(centre.locator('[data-testid^="region-LEFT_SLEEVE"]').first()).toContainText('10 × 7.5')
  await expect(centre.locator('[data-testid^="region-RIGHT_SLEEVE"]').first()).toContainText('10 × 7.5')
  // Nobody has measured this garment, so it is not ready by itself.
  await expect(centre.getByTestId('print-status').first()).toHaveAttribute('data-status', 'YELLOW')

  const [zip] = await Promise.all([admin.waitForEvent('download', { timeout: 60_000 }), centre.getByTestId('package-make').click()])
  expect(zip.suggestedFilename()).toBe(number + '-REVIEW-REQUIRED.zip')
  const file = test.info().outputPath('order.zip')
  await zip.saveAs(file)
  execFileSync('unzip', ['-tq', file])
  const names = execFileSync('unzip', ['-Z1', file]).toString().trim().split('\n')
  const expected = [['FRONT', 240, 160], ['LEFT-SLEEVE', 100, 75], ['RIGHT-SLEEVE', 100, 75]] as const
  const pngs = names.filter((n) => n.endsWith('.png') && !n.includes('ORIGINAL'))
  expect(pngs).toHaveLength(3)
  const pixels: Record<string, Buffer> = {}
  for (const [region, w, h] of expected) {
    const name = pngs.find((n) => n.includes('-' + region + '-'))!
    expect(name).toContain(`${w}x${h}mm-300ppi.png`)
    const image = execFileSync('unzip', ['-p', file, name], { maxBuffer: 50_000_000 })
    const meta = await sharp(image).metadata()
    expect([meta.width, meta.height, meta.density, meta.hasAlpha]).toEqual([Math.round((w / 25.4) * 300), Math.round((h / 25.4) * 300), 300, true])
    pixels[region] = image
  }
  // The right sleeve is the mirror image of the left one.
  const [left, right] = await Promise.all([sharp(pixels['LEFT-SLEEVE']).flop().raw().toBuffer(), sharp(pixels['RIGHT-SLEEVE']).raw().toBuffer()])
  expect(left.length).toBe(right.length)
  let off = 0
  for (let i = 0; i < left.length; i += 97) if (Math.abs(left[i] - right[i]) > 24) off++
  expect(off / (left.length / 97)).toBeLessThan(0.01)
  for (const part of ['README-AM.txt', 'manifest.json', 'PREFLIGHT-REPORT.pdf', 'ORDER-SUMMARY.pdf', 'placement-guide.pdf']) expect(names.some((n) => n.endsWith(part)), part).toBe(true)
  const words = names.filter((n) => /\.(json|txt)$/.test(n)).map((n) => execFileSync('unzip', ['-p', file, n]).toString()).join('\n')
  expect(words).not.toMatch(/077 ?123 ?456|77123456|Աբովյան|Customer/)

  // Once a person has looked and said yes, the name says so too.
  await centre.getByTestId('print-approve').click()
  await admin.getByTestId('confirm-ok').click()
  await expect(centre.getByTestId('print-status').first()).toHaveAttribute('data-status', 'GREEN')
  const [ready] = await Promise.all([admin.waitForEvent('download', { timeout: 60_000 }), centre.getByTestId('package-make').click()])
  await expect(centre.getByTestId('package-row').first()).toContainText(/ · [1-9]\d* (files|ֆայլ)/)
  expect(ready.suggestedFilename()).toBe(number + '-PRODUCTION.zip')
  await admin.close()
  expect(problems).toEqual([])
})
