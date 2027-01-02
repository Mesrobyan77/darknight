import { Router } from 'express'
import multer from 'multer'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { env } from '../../config/env.js'
import { badRequest } from '../../lib/errors.js'
import { analyzeRaster, openPicture, soundPicture } from '../../lib/image.js'
import { inTurn } from '../../lib/inTurn.js'
import { isPhotoUrl } from '../../lib/photoUrl.js'
import { storage } from '../../lib/storage/index.js'
import { requirePermission } from '../../middleware/auth.js'
import { validateBody } from '../../middleware/validate.js'
import { uploadLimiter } from '../../middleware/rateLimit.js'
import { getSetting, setSetting } from '../settings/settings.service.js'
import { DEFAULT_CONTENT, SECTION_IDS, type SiteContent } from './content.defaults.js'

export const CONTENT_KEY = 'site-content'

const text = (max: number) => z.string().trim().max(max)
const L = (max: number) => z.object({ hy: text(max), en: text(max) })
/** Only same-site paths or https links: no javascript: or data: URLs reach the storefront. */
const link = z.string().trim().max(500).refine((v) => v === '' || /^\/(?!\/)/.test(v) || /^https:\/\//i.test(v), 'Link must start with / or https://')
const image = z.string().trim().max(500).refine((v) => v === '' || isPhotoUrl(v), 'Image must be an uploaded file or an https URL')

export const contentSchema = z.object({
  announcement: z.object({ enabled: z.boolean(), text: L(200), link }),
  heroIntro: z.object({ title: L(120), subtitle: L(300), ctaLabel: L(60), ctaLink: link }),
  hero: z.array(z.object({ image, eyebrow: L(80), title: L(120), subtitle: L(300), ctaLabel: L(60), ctaLink: link })).max(8),
  tiles: z.array(z.object({ image, title: L(60), link })).max(8),
  occasions: z.array(z.object({ image, title: L(60), link })).max(8).optional(),
  steps: z.array(z.object({ title: L(80), text: L(300) })).max(8),
  benefits: z.array(z.object({ title: L(80), text: L(300) })).max(8),
  cta: z.object({ image, title: L(120), text: L(300), label: L(60), link }),
  contact: z.object({ phone: text(40), email: text(120), instagram: link, address: L(160), hours: L(120) }),
  pages: z
    .array(
      z.object({
        slug: z.string().trim().min(1).max(60).regex(/^[a-z0-9-]*[a-z0-9][a-z0-9-]*$/, 'Slug may contain lowercase letters, numbers and hyphens'),
        title: L(120),
        body: L(12000),
        published: z.boolean(),
      }),
    )
    .max(20)
    // The second page with an address could never be opened.
    .superRefine((pages, ctx) =>
      pages.forEach((page, i) => {
        if (pages.findIndex((other) => other.slug === page.slug) < i) ctx.addIssue({ code: 'custom', path: [i, 'slug'], message: 'Another page already has this address' })
      }),
    ),
  sections: z.array(z.object({ id: z.enum(SECTION_IDS), show: z.boolean(), title: L(120), text: L(300) })).max(SECTION_IDS.length).optional(),
  menu: z.array(z.object({ label: L(40), link, show: z.boolean() })).max(10).optional(),
  story: z.object({ title: L(120), text: L(400), chapters: z.array(z.object({ title: L(120), text: L(2000), image })).max(12) }).optional(),
  social: z.array(z.object({ label: text(40), link })).max(8).optional(),
  collections: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40).regex(/^[a-z0-9-]+$/),
        title: L(80),
        text: L(300),
        show: z.boolean(),
        items: z.array(z.object({ product: text(120).min(1), color: text(60), template: text(40), side: z.enum(['FRONT', 'BACK']) })).max(24),
      }),
    )
    .max(20)
    .optional(),
  templates: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40).regex(/^[a-z0-9-]+$/),
        hy: text(60),
        en: text(60),
        show: z.boolean(),
        side: z.enum(['FRONT', 'BACK']).optional(),
        parts: z
          .array(
            z.union([
              z.object({ text: text(40), fit: z.number().min(0.1).max(1), max: z.number().min(0.05).max(1).optional(), y: z.number().min(-1).max(1), font: text(60).optional() }),
              z.object({ image: z.string().trim().max(200).regex(/^\/photos\/[a-z0-9\/-]+\.(png|webp|jpg)$/), width: z.number().min(0.05).max(3), x: z.number().min(-1).max(1).optional(), y: z.number().min(-1).max(1) }),
              z.object({ art: text(40), width: z.number().min(0.05).max(1), x: z.number().min(-1).max(1).optional(), y: z.number().min(-1).max(1) }),
            ]),
          )
          .min(1)
          .max(6),
      }).refine((t) => t.hy || t.en, { path: ['name'], message: 'Give it a name' }),
    )
    .max(40)
    .optional(),
  phrases: z.array(text(60).min(1)).max(20).optional(),
})

export async function getContent(): Promise<SiteContent> {
  const stored = await getSetting<Partial<SiteContent>>(CONTENT_KEY)
  // Merge over defaults so a newly added block never leaves an older database empty.
  const content = { ...DEFAULT_CONTENT, ...(stored ?? {}) } as SiteContent
  // A section added later takes its place in an arrangement saved before it existed.
  const sections = [...content.sections]
  DEFAULT_CONTENT.sections.forEach((section, i) => {
    if (!sections.some((s) => s.id === section.id)) sections.splice(i, 0, section)
  })
  return { ...content, sections }
}

export const publicContentRouter = Router()
publicContentRouter.get(
  '/',
  ah(async (_req, res) => {
    const content = await getContent()
    res.json({ content: { ...content, pages: content.pages.filter((p) => p.published && (p.body.hy.trim() || p.body.en.trim())) } })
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
  limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1, fields: 4 },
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
    const sent = req.file.buffer
    const buffer = await inTurn(async () => {
      await analyzeRaster(sent)
      // A picture without a background gets a white one: JPG has none, and it would turn black.
      return openPicture(await soundPicture(sent)).rotate().resize({ width: 2000, withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer()
    })
    const key = 'photos/site-' + randomUUID() + '.jpg'
    await storage().put(key, buffer, { contentType: 'image/jpeg', visibility: 'public', cacheControl: 'public, max-age=604800' })
    res.status(201).json({ url: storage().url(key, 'public') })
  }),
)
