import fs from 'node:fs'
import path from 'node:path'

/**
 * End-to-end verification of the real purchase and production pipeline.
 *
 * This drives the running API exactly as the browser does — cookies, auth, uploads and
 * all — and asserts on what actually comes back. It is the proof that the flow described
 * in the build specification genuinely works, rather than merely rendering.
 *
 * Usage: npm run e2e
 */

const BASE = process.env.E2E_BASE ?? 'http://localhost:4000'

let passed = 0
let failed = 0
const failures: string[] = []

function check(label: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed++
    console.log('  \x1b[32mPASS\x1b[0m ' + label)
  } else {
    failed++
    failures.push(label)
    console.log('  \x1b[31mFAIL\x1b[0m ' + label + (detail !== undefined ? ' → ' + JSON.stringify(detail) : ''))
  }
}

function section(title: string): void {
  console.log('\n\x1b[1m' + title + '\x1b[0m')
}

/** A cookie jar, so the session behaves the way a browser session does. */
class Session {
  private cookies = new Map<string, string>()
  accessToken: string | null = null

  private header(): string {
    return [...this.cookies.entries()].map(([k, v]) => k + '=' + v).join('; ')
  }

  private absorb(response: Response): void {
    const raw = response.headers.getSetCookie?.() ?? []
    for (const cookie of raw) {
      const [pair] = cookie.split(';')
      const index = pair.indexOf('=')
      if (index > 0) this.cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim())
    }
  }

  async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: T; response: Response }> {
    const headers: Record<string, string> = { Cookie: this.header() }
    if (this.accessToken) headers.Authorization = 'Bearer ' + this.accessToken

    let payload: BodyInit | undefined
    if (body instanceof FormData) {
      payload = body
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }

    const response = await fetch(BASE + path, { method, headers, body: payload })
    this.absorb(response)

    const isJson = response.headers.get('content-type')?.includes('application/json')
    const data = (isJson ? await response.json() : await response.arrayBuffer()) as T
    return { status: response.status, data, response }
  }

  get = <T,>(path: string) => this.request<T>('GET', path)
  post = <T,>(path: string, body?: unknown) => this.request<T>('POST', path, body)
  put = <T,>(path: string, body?: unknown) => this.request<T>('PUT', path, body)
  patch = <T,>(path: string, body?: unknown) => this.request<T>('PATCH', path, body)
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** A tiny valid PNG, used to prove the upload and analysis path end to end. */
function makePng(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  )
}

const TEST_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">' +
  '<script>alert(1)</script>' +
  '<path d="M10 10 H90 V90 H10 Z" fill="#ff0000"/>' +
  '<circle cx="50" cy="50" r="24" fill="#00ff00"/>' +
  '</svg>'

async function main(): Promise<void> {
  console.log('\x1b[1mHAGNEM — end-to-end pipeline verification\x1b[0m')
  console.log('target: ' + BASE)

  const customer = new Session()
  const admin = new Session()
  const stamp = Date.now()

  /* ------------------------------- 1. Health ------------------------------- */
  section('1. Service health')
  const health = await customer.get<{ ok: boolean }>('/api/health')
  check('API responds', health.status === 200 && health.data.ok)

  /* ------------------------------ 2. Catalogue ----------------------------- */
  section('2. Catalogue')
  const products = await customer.get<{ items: Array<Record<string, never>>; total: number }>('/api/products?limit=5')
  check('products are listed', products.status === 200 && products.data.total > 0, products.data.total)

  const product = (products.data.items as unknown as Array<{
    id: string
    slug: string
    customization: { enabled: boolean; dpi: number; printAreas: Record<string, { widthPx: number; heightPx: number }> }
    colors: Array<{ color: string; sizes: Array<{ variantId: string; inStock: boolean; size: string }> }>
  }>).find((item) => item.customization.enabled)

  check('a customisable product exists', Boolean(product))
  if (!product) throw new Error('No customisable product to test with.')

  const variant = product.colors[0].sizes.find((size) => size.inStock)
  check('a purchasable variant exists', Boolean(variant))
  if (!variant) throw new Error('No in-stock variant.')

  const facets = await customer.get<{ colors: unknown[]; sizes: unknown[] }>('/api/products/facets')
  check('filter facets are derived from live data', facets.data.colors.length > 0 && facets.data.sizes.length > 0)

  /* --------------------------- 3. Authentication --------------------------- */
  section('3. Authentication')
  const email = 'e2e+' + stamp + '@darknight.am'
  const register = await customer.post<{ accessToken: string; user: { email: string } }>('/api/auth/register', {
    email,
    password: 'Darknight2026!',
    firstName: 'Test',
    lastName: 'Customer',
    phone: '077123456',
  })
  check('customer can register', register.status === 201 && Boolean(register.data.accessToken), register.data)
  customer.accessToken = register.data.accessToken

  const me = await customer.get<{ user: { email: string }; permissions: string[] }>('/api/auth/me')
  check('session resolves the customer', me.data.user?.email === email)
  check('customer holds no admin permissions', me.data.permissions.length === 0)

  const weak = await customer.post('/api/auth/register', {
    email: 'weak+' + stamp + '@darknight.am',
    password: 'short',
    firstName: 'A',
    lastName: 'B',
  })
  check('weak passwords are rejected', weak.status === 422, weak.status)

  /* ------------------------------- 4. Uploads ------------------------------ */
  section('4. Artwork upload and validation')

  const pngForm = new FormData()
  pngForm.append('file', new Blob([new Uint8Array(makePng())], { type: 'image/png' }), 'artwork.png')
  const pngUpload = await customer.post<{ asset: { id: string; kind: string; width: number } }>(
    '/api/uploads/design-assets',
    pngForm,
  )
  check('PNG upload succeeds', pngUpload.status === 201, pngUpload.data)
  check('PNG is identified as raster by decoding it', pngUpload.data.asset?.kind === 'RASTER')

  const svgForm = new FormData()
  svgForm.append('file', new Blob([TEST_SVG], { type: 'image/svg+xml' }), 'mark.svg')
  const svgUpload = await customer.post<{ asset: { id: string; kind: string } }>('/api/uploads/design-assets', svgForm)
  check('SVG upload succeeds', svgUpload.status === 201, svgUpload.data)
  check('SVG is preserved as vector, not rasterized', svgUpload.data.asset?.kind === 'VECTOR')

  const svgMarkup = await customer.get<{ markup: string }>('/api/uploads/design-assets/' + svgUpload.data.asset.id + '/svg')
  check('stored SVG markup is retrievable', svgMarkup.data.markup.includes('<path'))
  check('malicious script is stripped from the SVG', !svgMarkup.data.markup.includes('<script'))

  const bogusForm = new FormData()
  bogusForm.append('file', new Blob([new TextEncoder().encode('not an image at all')], { type: 'image/png' }), 'fake.png')
  const bogus = await customer.post('/api/uploads/design-assets', bogusForm)
  check('a file lying about its MIME type is rejected', bogus.status === 400, bogus.status)

  /* -------------------------------- 5. Design ------------------------------- */
  section('5. Design persistence and validation')

  // Front and back print areas legitimately differ per garment (a hoodie's front is
  // smaller because of the pocket), so each side uses its own dimensions.
  const area = product.customization.printAreas.FRONT
  const backArea = product.customization.printAreas.BACK ?? area

  const design = await customer.post<{ design: { id: string }; validation: { valid: boolean } }>('/api/designs', {
    productId: product.id,
    variantId: variant.variantId,
    name: 'E2E Armenian design',
    canvas: {
      unit: 'PX',
      dpi: product.customization.dpi,
      front: {
        width: area.widthPx,
        height: area.heightPx,
        objects: [
          {
            id: 'txt_1',
            type: 'text',
            name: 'Armenian headline',
            text: 'ԳԻՇԵՐԸ ՄԵՐՆ Է',
            fontFamily: 'Noto Sans Armenian',
            fontSize: 320,
            fontWeight: '700',
            fill: '#ffffff',
            textAlign: 'center',
            letterSpacing: 0,
            lineHeight: 1.15,
            x: 200,
            y: 400,
            width: 2400,
            height: 400,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            opacity: 1,
            zIndex: 0,
          },
          {
            id: 'svg_1',
            type: 'svg',
            name: 'Vector mark',
            assetId: svgUpload.data.asset.id,
            x: 900,
            y: 1400,
            width: 1200,
            height: 1200,
            scaleX: 1,
            scaleY: 1,
            rotation: 12,
            opacity: 1,
            zIndex: 1,
          },
        ],
      },
      back: { width: backArea.widthPx, height: backArea.heightPx, objects: [] },
    },
    printConfiguration: { front: true, back: false },
  })

  check('design is saved', design.status === 201, design.data)
  check('design passes server-side validation', design.data.validation?.valid === true, design.data.validation)

  const designId = design.data.design.id
  const reopened = await customer.get<{
    design: { canvas: { front: { objects: Array<{ type: string; text?: string }> } } }
    assets: Array<{ id: string; kind: string; markup?: string }>
  }>('/api/designs/' + designId)

  const frontObjects = reopened.data.design.canvas.front.objects
  check('design reopens with both objects', frontObjects.length === 2, frontObjects.length)
  check('text stays live text, not an image', frontObjects.some((o) => o.type === 'text'))
  check(
    'Armenian text survives the round trip unchanged',
    frontObjects.find((o) => o.type === 'text')?.text === 'ԳԻՇԵՐԸ ՄԵՐՆ Է',
  )
  check('vector stays a vector object', frontObjects.some((o) => o.type === 'svg'))
  check('reopened assets carry SVG markup for editing', reopened.data.assets.some((a) => Boolean(a.markup)))

  // A design that breaks the print area must be refused.
  const invalid = await customer.post<{ validation: { valid: boolean; issues: Array<{ code: string }> } }>(
    '/api/designs',
    {
      productId: product.id,
      variantId: variant.variantId,
      name: 'Out of bounds',
      canvas: {
        unit: 'PX',
        dpi: product.customization.dpi,
        front: {
          width: area.widthPx,
          height: area.heightPx,
          objects: [
            {
              id: 'bad_1',
              type: 'shape',
              shapeType: 'rectangle',
              fill: '#ffffff',
              x: area.widthPx - 50,
              y: 10,
              width: 900,
              height: 900,
              scaleX: 1,
              scaleY: 1,
              rotation: 0,
              opacity: 1,
              zIndex: 0,
            },
          ],
        },
        back: { width: backArea.widthPx, height: backArea.heightPx, objects: [] },
      },
      printConfiguration: { front: true, back: false },
    },
  )
  check(
    'artwork outside the print area is flagged',
    invalid.data.validation?.valid === false &&
      invalid.data.validation.issues.some((issue) => issue.code === 'OUTSIDE_PRINT_AREA'),
    invalid.data.validation?.issues,
  )

  /* --------------------------- 6. Pricing and cart -------------------------- */
  section('6. Server-authoritative pricing and cart')

  const quote = await customer.post<{ quote: { unitPrice: number; lineTotal: number } }>('/api/cart/quote', {
    productId: product.id,
    variantId: variant.variantId,
    quantity: 2,
    printConfiguration: { front: true, back: false },
    premiumPrint: false,
  })
  check('server returns a price quote', quote.status === 200 && quote.data.quote.lineTotal > 0, quote.data)
  check('line total equals unit price times quantity', quote.data.quote.lineTotal === quote.data.quote.unitPrice * 2)

  const addToCart = await customer.post<{ items: Array<{ lineTotal: number; designId: string }>; totals: { total: number } }>(
    '/api/cart/items',
    {
      productId: product.id,
      variantId: variant.variantId,
      designId,
      quantity: 2,
      printConfiguration: { front: true, back: false },
      premiumPrint: false,
    },
  )
  check('custom item is added to the cart', addToCart.status === 201, addToCart.data)
  check('cart line references its own design', addToCart.data.items?.[0]?.designId === designId)
  check('cart price matches the quote', addToCart.data.items?.[0]?.lineTotal === quote.data.quote.lineTotal)

  /* -------------------------------- 7. Order -------------------------------- */
  section('7. Order creation, snapshot and inventory')

  const before = await admin.get<{ items: unknown[] }>('/api/products/' + product.slug)
  void before

  const order = await customer.post<{
    order: { orderNumber: string; trackingToken: string; totals: { total: number } }
    payment: { provider: string; simulated: boolean }
  }>('/api/orders', {
    customer: { firstName: 'Test', lastName: 'Customer', phone: '077123456', email },
    delivery: { method: 'YEREVAN', city: 'Երևան', street: 'Աբովյան', building: '12', apartment: '4' },
    paymentProvider: 'CASH',
  })

  check('order is created', order.status === 201, order.data)
  check(
    'order number is human readable, not an ObjectId',
    /^HG-\d{4}-\d{6}$/.test(order.data.order?.orderNumber ?? ''),
    order.data.order?.orderNumber,
  )
  check('cash on delivery is not reported as a simulated payment', order.data.payment?.simulated === false)

  const trackingToken = order.data.order.trackingToken
  const tracking = await customer.get<{ order: { orderNumber: string }; steps: Array<{ status: string }> }>(
    '/api/track/' + trackingToken,
  )
  check('public tracking resolves the order', tracking.status === 200 && tracking.data.steps.length > 0)

  const emptied = await customer.get<{ items: unknown[] }>('/api/cart')
  check('cart is emptied after checkout', emptied.data.items.length === 0)

  /* ---------------------------- 8. Admin and files -------------------------- */
  section('8. Admin authorization and production files')

  const unauthorized = await customer.get('/api/admin/orders')
  check('a customer cannot reach the admin API', unauthorized.status === 403, unauthorized.status)

  const adminLogin = await admin.post<{ accessToken: string; permissions: string[] }>('/api/auth/admin/login', {
    email: process.env.SEED_ADMIN_EMAIL ?? 'admin@darknight.am',
    password: process.env.SEED_ADMIN_PASSWORD ?? 'Darknight2026!',
  })
  check('admin can sign in', adminLogin.status === 200, adminLogin.data)
  admin.accessToken = adminLogin.data.accessToken
  check('admin holds permissions', (adminLogin.data.permissions ?? []).includes('orders:write'))

  const customerAsAdmin = await customer.post('/api/auth/admin/login', { email, password: 'Darknight2026!' })
  check('a customer cannot sign in through the admin form', customerAsAdmin.status === 401, customerAsAdmin.status)

  const adminOrders = await admin.get<{ items: Array<{ id: string; orderNumber: string }> }>('/api/admin/orders')
  check('admin sees the new order', adminOrders.data.items.some((o) => o.orderNumber === order.data.order.orderNumber))

  const day = (ms: number) => new Date(Date.now() + 4 * 3_600_000 + ms).toISOString().slice(0, 10)
  const report = '/api/admin/orders/report?from=' + day(0) + '&to='
  const rows = await admin.get<{ orders: Array<{ orderNumber: string; totals: Record<string, number>; items: unknown[] }> }>(report + day(0))
  const mine = rows.data.orders?.find((o) => o.orderNumber === order.data.order.orderNumber)
  check('the accountant report holds today\'s order with its items', (mine?.items.length ?? 0) > 0, rows.status)
  check(
    'the report adds up to the total',
    Boolean(mine) && mine!.totals.subtotal + mine!.totals.printTotal - mine!.totals.discount + mine!.totals.delivery === mine!.totals.total,
    mine?.totals,
  )
  check('a reversed range is refused', (await admin.get(report + day(-86_400_000))).status === 422)
  check('a customer cannot read the report', (await customer.get(report + day(0))).status === 403)

  const orderId = adminOrders.data.items.find((o) => o.orderNumber === order.data.order.orderNumber)!.id
  const adminOrder = await admin.get<{ items: Array<{ design: { name: string; fonts: string[] } | null }> }>('/api/admin/orders/' + orderId)
  check('admin can inspect the frozen design', Boolean(adminOrder.data.items[0]?.design))

  type Region = { id: string; name: string; widthMm: number; heightMm: number; widthPx: number; heightPx: number; outputPpi: number; content: string }
  type Package = { id: string; status: string; fileName?: string; error?: string }
  const centre = await admin.get<{ items: Array<{ id: string; report: { status: string; calibrated: boolean; regions: Region[] } }> }>('/api/admin/print/orders/' + orderId)
  const printed = centre.data.items?.[0]
  check('the print centre lists the parts that carry art', (printed?.report.regions.length ?? 0) > 0, centre.status)
  check('a garment nobody measured is never called ready by itself', printed?.report.calibrated === false && printed.report.status !== 'GREEN', printed?.report.status)
  check('a customer cannot open the print centre', (await customer.get('/api/admin/print/orders/' + orderId)).status === 403)

  /* --------------------------- 9. Download and verify ----------------------- */
  section('9. Production file contents')

  const outDir = path.resolve(process.cwd(), '.e2e-exports')
  fs.mkdirSync(outDir, { recursive: true })

  for (const region of printed?.report.regions ?? []) {
    for (const format of ['PNG', 'PDF', 'SVG', 'TIFF']) {
      if (format === 'SVG' && region.content === 'raster') continue
      const download = await admin.get<ArrayBuffer>('/api/admin/print/items/' + printed!.id + '/regions/' + region.id + '/file?format=' + format)
      const buffer = Buffer.from(download.data)
      const label = region.name + ' ' + format
      fs.writeFileSync(path.join(outDir, region.name + '.' + format.toLowerCase()), buffer)
      check(label + ' downloads with content', download.status === 200 && buffer.length > 100, buffer.length)

      // Verify each file really is the format it claims to be, by its own bytes.
      if (format === 'PNG') {
        check(label + ' has a PNG signature', buffer.subarray(1, 4).toString() === 'PNG')
        const [w, h] = [buffer.readUInt32BE(16), buffer.readUInt32BE(20)]
        const exact = (mm: number) => Math.round((mm / 25.4) * region.outputPpi)
        check(label + ' has the pixels its size asks for', w === exact(region.widthMm) && h === exact(region.heightMm), { w, h, region })
        const density = buffer.indexOf('pHYs')
        check(label + ' says its true density', density > 0 && buffer.readUInt32BE(density + 4) === Math.round(region.outputPpi / 0.0254), density)
      }
      if (format === 'TIFF') check(label + ' is a TIFF', ['II*\0', 'MM\0*'].includes(buffer.subarray(0, 4).toString('latin1')))
      if (format === 'SVG') {
        const text = buffer.toString('utf8')
        check(label + ' is well formed', text.includes('<svg') && text.includes('</svg>'))
        check(label + ' keeps the Armenian text as vector paths', text.includes('<path'))
        check(label + ' records its size in millimetres', /width="[\d.]+mm"/.test(text))
      }
      if (format === 'PDF') check(label + ' is a real PDF document', buffer.subarray(0, 5).toString() === '%PDF-')
    }
  }

  const asked = await admin.post<{ package: Package }>('/api/admin/print/orders/' + orderId + '/packages', {})
  let zip = asked.data.package
  for (let attempt = 0; attempt < 60 && zip && ['QUEUED', 'BUILDING'].includes(zip.status); attempt++) {
    await sleep(1000)
    zip = (await admin.get<{ package: Package }>('/api/admin/print/packages/' + zip.id)).data.package
  }
  check('the ZIP of the order is made', zip?.status === 'READY', zip ?? asked.data)
  check('a ZIP nobody checked says so in its name', Boolean(zip?.fileName?.includes('REVIEW-REQUIRED')), zip?.fileName)
  const saved = await admin.get<ArrayBuffer>('/api/admin/print/packages/' + zip?.id + '/download')
  check('the ZIP downloads', Buffer.from(saved.data).subarray(0, 2).toString() === 'PK', saved.status)
  check('a customer cannot download the ZIP', (await customer.get('/api/admin/print/packages/' + zip?.id + '/download')).status === 403)

  /* ----------------------- 10. Production status flow ----------------------- */
  section('10. Production workflow and inventory')

  const confirm = await admin.patch('/api/admin/orders/' + orderId + '/status', { status: 'CONFIRMED' })
  check('order can be confirmed', confirm.status === 200, confirm.data)

  const illegal = await admin.patch('/api/admin/orders/' + orderId + '/status', { status: 'DELIVERED' })
  check('an illegal status jump is refused', illegal.status === 400, illegal.status)

  const customerView = await customer.get<{ order: { status: string } }>('/api/track/' + trackingToken)
  check('the customer sees the updated status', customerView.data.order.status === 'CONFIRMED', customerView.data.order)

  const inventory = await admin.get<{ items: Array<{ variantId: string; reserved: number }> }>(
    '/api/admin/inventory?search=' + encodeURIComponent(product.slug.slice(0, 8)),
  )
  const reservedRow = inventory.data.items.find((row) => row.variantId === variant.variantId)
  check('stock is reserved for the order, not yet deducted', (reservedRow?.reserved ?? 0) >= 2, reservedRow)

  /* --------------------------------- Result --------------------------------- */
  console.log('\n' + '─'.repeat(60))
  console.log('\x1b[1m' + passed + ' passed, ' + failed + ' failed\x1b[0m')
  if (failed > 0) {
    console.log('\x1b[31mFailures:\x1b[0m')
    for (const failure of failures) console.log('  · ' + failure)
    process.exitCode = 1
  } else {
    console.log('\x1b[32mThe full pipeline works end to end.\x1b[0m')
  }
  console.log('production files written to ' + outDir)
}

main().catch((error) => {
  console.error('\n\x1b[31mE2E run crashed:\x1b[0m', error)
  process.exitCode = 1
})
