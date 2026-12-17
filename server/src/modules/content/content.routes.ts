import { Router } from 'express'
import sharp from 'sharp'
import multer from 'multer'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest } from '../../lib/errors.js'
import { storage } from '../../lib/storage/index.js'
import { requirePermission } from '../../middleware/auth.js'
import { validateBody } from '../../middleware/validate.js'
import { uploadLimiter } from '../../middleware/rateLimit.js'
import { getSetting, setSetting } from '../settings/settings.service.js'
import { DEFAULT_CONTENT, type SiteContent } from './content.defaults.js'

export const CONTENT_KEY = 'site-content'

const text = (max: number) => z.string().trim().max(max)
const L = (max: number) => z.object({ hy: text(max), en: text(max) })
/** Only same-site paths or https links: no javascript: or data: URLs reach the storefront. */
const link = z.string().trim().max(500).refine((v) => v === '' || /^\/(?!\/)/.test(v) || /^https:\/\//i.test(v), 'Link must start with / or https://')
const image = z.string().trim().max(500).refine((v) => v === '' || /^\/uploads\//.test(v) || /^https:\/\//i.test(v), 'Image must be an uploaded file or an https URL')

export const contentSchema = z.object({
  announcement: z.object({ enabled: z.boolean(), text: L(200), link }),
  heroIntro: z.object({ title: L(120), subtitle: L(300), ctaLabel: L(60), ctaLink: link }),
  hero: z.array(z.object({ image, eyebrow: L(80), title: L(120), subtitle: L(300), ctaLabel: L(60), ctaLink: link })).max(8),
  tiles: z.array(z.object({ image, title: L(60), link })).max(8),
  steps: z.array(z.object({ title: L(80), text: L(300) })).max(8),
  benefits: z.array(z.object({ title: L(80), text: L(300) })).max(8),
  cta: z.object({ image, title: L(120), text: L(300), label: L(60), link }),
  contact: z.object({ phone: text(40), email: text(120), instagram: link, address: L(160), hours: L(120) }),
  pages: z
    .array(
      z.object({
        slug: z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/, 'Slug may contain lowercase letters, numbers and hyphens'),
        title: L(120),
        body: L(12000),
        published: z.boolean(),
      }),
    )
    .max(20),
})

export async function getContent(): Promise<SiteContent> {
  const stored = await getSetting<Partial<SiteContent>>(CONTENT_KEY)
  // Merge over defaults so a newly added block never leaves an older database empty.
  return { ...DEFAULT_CONTENT, ...(stored ?? {}) } as SiteContent
}

export const publicContentRouter = Router()
publicContentRouter.get(
  '/',
  ah(async (_req, res) => {
    const content = await getContent()
    res.json({ content: { ...content, pages: content.pages.filter((p) => p.published) } })
  }),
)

export const adminContentRouter = Router()

adminContentRouter.get(
  '/content',
  requirePermission('settings:write'),
  ah(async (_req, res) => {
    res.json({ content: await getContent(), defaults: DEFAULT_CONTENT })
  }),
)

adminContentRouter.put(
  '/content',
  requirePermission('settings:write'),
  validateBody(contentSchema),
  ah(async (req, res) => {
    await setSetting(CONTENT_KEY, req.body, req.auth?.id)
    res.json({ content: await getContent() })
  }),
)

/* ------------------------------ Image uploads ------------------------------ */

const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 4 },
})

/**
 * Site imagery for the storefront. Decoded and re-encoded with sharp, so what is stored is
 * always a real raster image; SVG and anything else is refused.
 */
adminContentRouter.post(
  '/media',
  requirePermission('settings:write'),
  uploadLimiter,
  mediaUpload.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw badRequest('No file was received. Choose a PNG, JPG or WEBP image.')
    let image: ReturnType<typeof sharp>
    try {
      image = sharp(req.file.buffer, { limitInputPixels: 80_000_000 })
      const meta = await image.metadata()
      if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) throw new Error('format')
    } catch {
      throw badRequest('The file is not a valid PNG, JPG or WEBP image.')
    }
    const buffer = await image.rotate().resize({ width: 2000, withoutEnlargement: true }).jpeg({ quality: 84, mozjpeg: true }).toBuffer()
    const key = 'photos/site-' + randomUUID() + '.jpg'
    await storage().put(key, buffer, { contentType: 'image/jpeg', visibility: 'public', cacheControl: 'public, max-age=604800' })
    res.status(201).json({ url: storage().url(key, 'public') })
  }),
)
