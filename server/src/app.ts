import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { env } from './config/env.js'
import { attachAuth, guestSession } from './middleware/auth.js'
import { errorHandler, notFoundHandler } from './middleware/error.js'
import { apiLimiter } from './middleware/rateLimit.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { productsRouter } from './modules/products/products.routes.js'
import { categoriesRouter } from './modules/categories/categories.routes.js'
import { fontsRouter } from './modules/fonts/fonts.routes.js'
import { uploadsRouter } from './modules/uploads/uploads.routes.js'
import { designsRouter } from './modules/designs/designs.routes.js'
import { cartRouter } from './modules/cart/cart.routes.js'
import { ordersRouter, trackRouter } from './modules/orders/orders.routes.js'
import { paymentsRouter } from './modules/payments/payments.routes.js'
import { exportsRouter } from './modules/exports/exports.routes.js'
import { accountRouter } from './modules/account/account.routes.js'
import { adminRouter } from './modules/admin/index.js'
import { publicSettingsRouter } from './modules/settings/settings.routes.js'
import { publicContentRouter } from './modules/content/content.routes.js'
import { seoRouter } from './modules/seo/seo.routes.js'
import { forgetsCatalog } from './lib/catalogMemory.js'
import { isPublicStorageKey } from './lib/storage/publicKeys.js'
import { storage } from './lib/storage/index.js'

// The built storefront (web/dist). When present, this server serves it too, so the whole
// platform runs from one address.
const WEB_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist')

export function createApp() {
  const app = express()

  app.set('trust proxy', 1)

  app.use(
    helmet({
      // The API serves JSON and files; the SPA is served separately with its own policy.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  )

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin
      // Requests from the site's own address (the storefront is served by this server) are
      // always allowed; other origins must be listed in CORS_ORIGINS.
      let sameOrigin = false
      try {
        sameOrigin = Boolean(origin) && new URL(origin as string).host === req.headers.host
      } catch {
        sameOrigin = false
      }
      // In development the storefront runs on its own port (Vite) and proxies here.
      const localDev = !env.isProd && Boolean(origin) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin as string)
      if (!origin || sameOrigin || localDev || env.CORS_ORIGINS.includes(origin)) {
        return callback(null, { origin: true, credentials: true })
      }
      callback(new Error('Origin not allowed by CORS'))
    }),
  )

  app.use(cookieParser())
  // Gateway callbacks are verified against the exact bytes sent, so keep them raw.
  app.use('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }))
  // Design payloads carry structured canvas JSON plus optional preview data URLs.
  app.use(express.json({ limit: '12mb' }))
  app.use(express.urlencoded({ extended: true, limit: '1mb' }))

  if (!env.isTest) {
    app.use(morgan(env.isProd ? 'combined' : 'dev'))
  }

  // SEO endpoints are served at the site root, outside the /api namespace.
  app.use('/', seoRouter)

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'shop-api', env: env.NODE_ENV, time: new Date().toISOString() })
  })

  // Only intentionally public objects are served directly. Customer artwork and production
  // files share the same storage root, so everything else returns 404 here and is only
  // reachable through the authorized /api/uploads/file routes.
  app.use(
    '/uploads',
    (req, res, next) => {
      if (!isPublicStorageKey(req.path)) {
        res.status(404).end()
        return
      }
      next()
    },
    // With remote storage (Cloudinary, S3) public objects live elsewhere: send the browser there.
    (req, res, next) => {
      if (env.STORAGE_DRIVER === 'local') return next()
      const key = decodeURIComponent(req.path).replace(/^\/+/, '')
      res.setHeader('Cache-Control', 'public, max-age=3600')
      res.redirect(302, storage().url(key, 'public'))
    },
    express.static(path.resolve(process.cwd(), env.STORAGE_LOCAL_DIR), {
      maxAge: '30d',
      setHeaders(res, filePath) {
        res.setHeader('X-Content-Type-Options', 'nosniff')
        if (filePath.endsWith('.svg')) {
          res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
        }
      },
    }),
  )

  app.use('/api', apiLimiter)
  app.use('/api', guestSession)

  // The same for everyone: who is asking is not looked up in the database for these.
  app.use('/api/products', productsRouter)
  app.use('/api/categories', categoriesRouter)
  app.use('/api/fonts', fontsRouter)
  app.use('/api/settings/content', publicContentRouter)
  app.use('/api/settings', publicSettingsRouter)

  app.use('/api', attachAuth)
  // Only these change garments, prices or stock.
  app.use(['/api/admin', '/api/orders', '/api/track', '/api/payments'], forgetsCatalog)
  app.use('/api/auth', authRouter)
  app.use('/api/uploads', uploadsRouter)
  app.use('/api/designs', designsRouter)
  app.use('/api/cart', cartRouter)
  app.use('/api/orders', ordersRouter)
  app.use('/api/track', trackRouter)
  app.use('/api/payments', paymentsRouter)
  app.use('/api/exports', exportsRouter)
  app.use('/api/account', accountRouter)
  app.use('/api/admin', adminRouter)

  if (fs.existsSync(path.join(WEB_DIST, 'index.html'))) {
    const shell = fs
      .readFileSync(path.join(WEB_DIST, 'index.html'), 'utf8')
      .replace('content="/share-hagnem.jpg"', 'content="' + env.PUBLIC_BASE_URL + '/share-hagnem.jpg"')
    app.use(
      express.static(WEB_DIST, {
        index: false,
        setHeaders(res, filePath) {
          // Vite fingerprints everything under /assets, so it can be cached for good.
          if (filePath.includes(path.sep + 'assets' + path.sep)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          }
        },
      }),
    )
    // Client-side routes: anything that is not the API or an upload gets the app shell.
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/assets/')) return next()
      res.setHeader('Cache-Control', 'no-cache')
      res.type('html').send(shell)
    })
  }

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
