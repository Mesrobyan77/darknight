import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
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

/** What the AI printer of January 2027 stumbled over. */
test('the printer: cut art in the PDF, a film too narrow, two packages at once, a stage that moved, measurements nobody took', async ({ page }) => {
  test.setTimeout(180_000)
  await adminLogin(page)
  const token = await page.evaluate(async () => (await (await fetch('/api/auth/refresh', { method: 'POST' })).json()).accessToken as string)
  const call = (method: string, url: string, data?: unknown) => page.request.fetch('/api' + url, { method, data, headers: { authorization: 'Bearer ' + token } })
  const origin = new URL(page.url()).origin

  // A rectangle larger than the garment: it is cut by the cloth's edge and by the sleeves' seams.
  const product = (await (await page.request.get('/api/products/apex-t-shirt')).json()).product
  const size = product.colors.flatMap((c: { sizes: Array<{ inStock: boolean }> }) => c.sizes).find((s: { inStock: boolean }) => s.inStock)
  const area = product.customization.printAreas.FRONT
  const wide = { id: 'a1', type: 'shape', shapeType: 'rectangle', fill: '#cc3333', x: -area.widthPx * 0.2, y: area.heightPx * 0.05, width: area.widthPx * 1.4, height: area.heightPx * 0.6, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, zIndex: 0 }
  const guest = await page.context().browser()!.newContext()
  const shop = guest.request
  const only = { front: true, back: false }
  const made = await (await shop.post(origin + '/api/designs', { data: { name: 'Wide', productId: product.id, variantId: size.variantId, canvas: { front: { width: area.widthPx, height: area.heightPx, objects: [wide] }, back: { width: area.widthPx, height: area.heightPx, objects: [] } }, printConfiguration: only } })).json()
  expect(made.design?.id, JSON.stringify(made)).toBeTruthy()
  await shop.post(origin + '/api/cart/items', { data: { productId: product.id, variantId: size.variantId, designId: made.design.id, quantity: 1, printConfiguration: only, premiumPrint: false } })
  const order = (await (await shop.post(origin + '/api/orders', { data: { customer: { firstName: 'Wide', lastName: 'Order', phone: '077123456' }, delivery: { method: 'PICKUP' }, paymentProvider: 'CASH' } })).json()).order
  await guest.close()
  const orderId = (await (await call('GET', '/admin/orders?search=' + order.orderNumber)).json()).items[0].id as string
  const job = (await (await call('GET', '/admin/production?search=' + order.orderNumber)).json()).items[0]

  // The PDF cuts with paths. A cut made of masks shows a scrap of the picture in some programs.
  const centre = await (await call('GET', '/admin/print/orders/' + orderId)).json()
  const [item] = centre.items
  const front = item.report.regions.find((r: { region: string }) => r.region === 'FRONT')
  const file = (format: string) => call('GET', '/admin/print/items/' + item.id + '/regions/' + front.id + '/file?format=' + format)
  const [pdf, png] = [await (await file('PDF')).body(), await (await file('PNG')).body()]
  expect(pdf.toString('latin1')).not.toContain('/Luminosity')
  if (process.platform === 'darwin') {
    const at = test.info().outputPath('front.pdf')
    writeFileSync(at, pdf)
    execFileSync('sips', ['-s', 'format', 'png', '-Z', '500', at, '--out', at + '.png'], { stdio: 'ignore' })
    const { width, height } = await sharp(at + '.png').metadata()
    const flat = (from: string | Buffer) => sharp(from, { limitInputPixels: false }).resize(width, height, { fit: 'fill' }).flatten({ background: '#808080' }).removeAlpha().raw().toBuffer()
    const [a, b] = await Promise.all([flat(at + '.png'), flat(png)])
    let off = 0
    for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) > 60) off++
    expect(off / (a.length / 3)).toBeLessThan(0.01)
  }

  // A film that is too narrow says so before, and the package says so after.
  await page.goto('/admin/production/' + job.id)
  const box = page.getByTestId('print-center')
  await box.locator('.print-center__more summary').click()
  await box.getByTestId('film-on').check()
  await expect(box.getByTestId('film-too-narrow')).toHaveCount(0)
  await box.getByTestId('film-filmMm').fill('-5')
  await expect(box.getByText('A number from 10 to 200 cm')).toBeVisible()
  await expect(box.getByTestId('package-make')).toBeDisabled()
  await box.getByTestId('film-filmMm').fill('20')
  await expect(box.getByTestId('film-too-narrow')).toContainText('1. Front')
  await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), box.getByTestId('package-make').click()])
  await expect(box.getByTestId('not-on-film').first()).toContainText('1. Front')

  // Another kind of package asked for meanwhile is its own package; the same one is not made twice.
  const ask = async (contents: string) => (await (await call('POST', '/admin/print/orders/' + orderId + '/packages', { contents })).json()).package as { id: string; contents: string }
  const [pngs, again, pdfs] = [await ask('PNG'), await ask('PNG'), await ask('PDF')]
  expect(again.id).toBe(pngs.id)
  expect([pngs.contents, pdfs.contents]).toEqual(['PNG', 'PDF'])

  // A file by itself carries the order, the line and the size in its name.
  const [one] = await Promise.all([page.waitForEvent('download'), box.getByTestId('region-file-' + front.id + '-PNG').click()])
  expect(one.suggestedFilename()).toMatch(new RegExp('^' + order.orderNumber + '-01-.+-FRONT-\\d+x\\d+mm-\\d+ppi\\.png$'))

  // A page left open does not undo what was done since.
  expect((await call('PATCH', '/admin/production/' + job.id + '/stage', { stage: 'QUALITY_CHECK' })).ok()).toBe(true)
  await page.getByRole('button', { name: 'Confirmed', exact: true }).click()
  await expect(page.getByText('The stage was changed elsewhere', { exact: false })).toBeVisible()
  expect((await (await call('GET', '/admin/production/' + job.id)).json()).job.stage).toBe('QUALITY_CHECK')

  // Nothing was measured, so nothing can be confirmed.
  const profile = { calibrated: true, demonstration: false, method: 'DTF', ppi: 300, mirrored: false, whiteUnderbase: false, sidePanels: false, sizes: { M: {} } }
  const refused = await call('PUT', '/admin/products/' + product.id + '/production', profile)
  expect([refused.status(), (await refused.json()).error.code]).toEqual([400, 'NOT_MEASURED'])

  expect((await call('PATCH', '/admin/orders/' + orderId + '/status', { status: 'CANCELLED' })).ok()).toBe(true)
  await page.reload()
  await expect(page.getByTestId('job-cancelled')).toBeVisible()
})
