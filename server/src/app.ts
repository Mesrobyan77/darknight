import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import path from 'node:path'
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
import { seoRouter } from './modules/seo/seo.routes.js'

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
    cors({
      origin(origin, callback) {
        if (!origin || env.CORS_ORIGINS.includes(origin)) return callback(null, true)
        callback(new Error('Origin not allowed by CORS'))
      },
      credentials: true,
    }),
  )

  app.use(cookieParser())
  // Design payloads carry structured canvas JSON plus optional preview data URLs.
  app.use(express.json({ limit: '12mb' }))
  app.use(express.urlencoded({ extended: true, limit: '1mb' }))

  if (!env.isTest) {
    app.use(morgan(env.isProd ? 'combined' : 'dev'))
  }

  // SEO endpoints are served at the site root, outside the /api namespace.
  app.use('/', seoRouter)

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'darknight-api', env: env.NODE_ENV, time: new Date().toISOString() })
  })

  // Public artwork and preview files written by the local storage driver.
  app.use(
    '/uploads',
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
  app.use('/api', guestSession, attachAuth)

  app.use('/api/auth', authRouter)
  app.use('/api/products', productsRouter)
  app.use('/api/categories', categoriesRouter)
  app.use('/api/fonts', fontsRouter)
  app.use('/api/settings', publicSettingsRouter)
  app.use('/api/uploads', uploadsRouter)
  app.use('/api/designs', designsRouter)
  app.use('/api/cart', cartRouter)
  app.use('/api/orders', ordersRouter)
  app.use('/api/track', trackRouter)
  app.use('/api/payments', paymentsRouter)
  app.use('/api/exports', exportsRouter)
  app.use('/api/account', accountRouter)
  app.use('/api/admin', adminRouter)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
