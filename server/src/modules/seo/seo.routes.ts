import { Router } from 'express'
import { ah } from '../../lib/asyncHandler.js'
import { Category } from '../../models/Category.js'
import { Product } from '../../models/Product.js'
import { env } from '../../config/env.js'

export const seoRouter = Router()

/** The public site origin, which differs from the API origin in production. */
const SITE = process.env.SITE_BASE_URL || env.PUBLIC_BASE_URL

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Sitemap generated from live catalogue data.
 *
 * Only pages worth indexing are listed: the studio, cart, checkout, account and admin are
 * deliberately excluded, matching robots.txt.
 */
seoRouter.get(
  '/sitemap.xml',
  ah(async (_req, res) => {
    const [products, categories] = await Promise.all([
      Product.find({ active: true }).select('slug updatedAt').sort({ updatedAt: -1 }).lean(),
      Category.find({ active: true }).select('slug updatedAt').lean(),
    ])

    const entries: Array<{ path: string; lastmod?: Date; priority: string; changefreq: string }> = [
      { path: '/', priority: '1.0', changefreq: 'weekly' },
      { path: '/shop', priority: '0.9', changefreq: 'daily' },
      { path: '/collections', priority: '0.7', changefreq: 'weekly' },
      { path: '/story', priority: '0.5', changefreq: 'monthly' },
      ...categories.map((category) => ({
        path: '/shop/' + category.slug,
        lastmod: category.updatedAt,
        priority: '0.8',
        changefreq: 'weekly',
      })),
      ...products.map((product) => ({
        path: '/product/' + product.slug,
        lastmod: product.updatedAt,
        priority: '0.8',
        changefreq: 'weekly',
      })),
    ]

    const body =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      entries
        .map(
          (entry) =>
            '  <url>\n' +
            '    <loc>' + escapeXml(SITE + entry.path) + '</loc>\n' +
            (entry.lastmod ? '    <lastmod>' + new Date(entry.lastmod).toISOString().slice(0, 10) + '</lastmod>\n' : '') +
            '    <changefreq>' + entry.changefreq + '</changefreq>\n' +
            '    <priority>' + entry.priority + '</priority>\n' +
            '  </url>',
        )
        .join('\n') +
      '\n</urlset>\n'

    res.setHeader('Content-Type', 'application/xml; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=3600')
    res.send(body)
  }),
)

seoRouter.get('/robots.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /account',
      'Disallow: /checkout',
      'Disallow: /studio',
      'Disallow: /track/',
      'Disallow: /api/',
      '',
      'Sitemap: ' + SITE + '/sitemap.xml',
      '',
    ].join('\n'),
  )
})
