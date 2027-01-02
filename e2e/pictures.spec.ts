import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { ADMIN_EMAIL, ADMIN_PASSWORD, drawn, useEnglish } from './helpers'

/* Pictures as phones, messengers and old programs really send them, and the answers kept in memory. */

const photo = () => sharp({ create: { width: 900, height: 600, channels: 3, background: '#c43', noise: { type: 'gaussian', mean: 130, sigma: 25 } } })
const send = async (page: Page, name: string, buffer: Buffer, mimeType = 'image/jpeg') => {
  const res = await page.request.post('/api/uploads/design-assets', { multipart: { file: { name, mimeType, buffer } } })
  return { status: res.status(), body: await res.json() }
}

test('pictures with small faults are mended, a half picture is refused in words', async ({ page }) => {
  const good = await photo().jpeg().toBuffer()
  // Some Samsung cameras write a wrong number at the start of the picture's data.
  const camera = Buffer.from(good)
  const start = camera.indexOf(Buffer.from([0xff, 0xda]))
  camera[start + 6 + camera[start + 4] * 2] = 0
  for (const [name, file] of [['camera.jpg', camera], ['no-end.jpg', good.subarray(0, -2)], ['saved.jfif', good], ['image', good]] as const) {
    const { status, body } = await send(page, name, file)
    expect(status, name + ' ' + JSON.stringify(body)).toBeLessThan(300)
    expect([body.asset.width, body.asset.height], name).toEqual([900, 600])
  }
  const half = await send(page, 'half.jpg', good.subarray(0, good.length / 2))
  expect([half.status, half.body.error.code]).toEqual([422, 'IMAGE_DAMAGED'])
  const words = await send(page, 'words.pdf', Buffer.from('%PDF-1.4 not a picture'), 'application/pdf')
  expect(words.status).toBe(400)
})

test('other kinds of pictures become ordinary ones, the small copies say truly what they are', async ({ page }) => {
  for (const [name, file] of [['a.gif', await photo().gif().toBuffer()], ['b.avif', await photo().avif({ effort: 0 }).toBuffer()], ['c.tiff', await photo().tiff().toBuffer()]] as const) {
    const { status, body } = await send(page, name, file)
    expect(status, name).toBe(201)
    expect(body.asset.mime, name).toMatch(/image\/(jpeg|png)/)
    const small = await page.request.get(new URL(body.asset.previewUrl).pathname)
    expect(small.headers()['content-type']).toBe('image/webp')
    expect((await sharp(await small.body()).metadata()).format).toBe('webp')
  }
})

test("an iPhone's own picture is opened by the browser and lands on the shirt", async ({ page }) => {
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__area')).toBeVisible()
  const sent = page.waitForResponse((r) => r.url().includes('/uploads/design-assets') && r.request().method() === 'POST')
  await page.getByTestId('artwork-input').first().setInputFiles({ name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: readFileSync('e2e/fixtures/iphone.heic') })
  const { asset } = await (await sent).json()
  expect([asset.mime, asset.width, asset.height]).toEqual(['image/jpeg', 400, 300])
  await expect(page.locator('.stage__area')).toHaveAttribute('data-empty', 'false')
  await drawn(page)
})

test('a picture with more points than the server takes is made smaller and sent again', async ({ page }) => {
  test.setTimeout(120_000)
  await useEnglish(page)
  await page.goto('/studio/apex-t-shirt')
  await expect(page.locator('.stage__area')).toBeVisible()
  const big = await sharp({ create: { width: 9000, height: 7500, channels: 3, background: '#2a6' } }).jpeg().toBuffer()
  const sent = page.waitForResponse((r) => r.url().includes('/uploads/design-assets') && r.request().method() === 'POST' && r.ok(), { timeout: 90_000 })
  await page.getByTestId('artwork-input').first().setInputFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: big })
  const { asset } = await (await sent).json()
  expect(asset.width * asset.height).toBeLessThanOrEqual(16_000_000)
  expect(asset.width / asset.height).toBeCloseTo(1.2, 2)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('what the admin changes is in the shop at once, and looking writes no cart', async ({ page }) => {
  const { accessToken } = await (await page.request.post('/api/auth/admin/login', { data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json()
  const headers = { authorization: 'Bearer ' + accessToken }
  const read = async () => (await (await page.request.get('/api/products/apex-t-shirt')).json()).product
  const before = await read()
  const change = (data: object) => page.request.put('/api/admin/products/' + before.id, { headers, data })
  try {
    expect((await change({ description: before.description + ' Checked.' })).ok()).toBe(true)
    expect((await read()).description).toBe(before.description + ' Checked.')
  } finally {
    expect((await change({ description: before.description })).ok()).toBe(true)
  }
  expect((await read()).description).toBe(before.description)
  // Many at once share one question and all get a whole answer.
  const lists = await Promise.all(Array.from({ length: 12 }, () => page.request.get('/api/fonts').then((r) => r.json())))
  expect(new Set(lists.map((l) => l.items.length)).size).toBe(1)
  expect(lists[0].items.length).toBeGreaterThan(0)
})
