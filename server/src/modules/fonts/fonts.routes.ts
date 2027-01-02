import { Router } from 'express'
import { ah } from '../../lib/asyncHandler.js'
import { remembered } from '../../lib/catalogMemory.js'
import { Font } from '../../models/Font.js'

export const fontsRouter = Router()

/** The editor's font picker is driven entirely by this registry. */
fontsRouter.get(
  '/',
  ah(async (_req, res) => {
    const fonts = await remembered('fonts', () => Font.find({ isActive: true }).sort({ sortOrder: 1, displayName: 1 }).lean())
    res.json({
      items: fonts.map((f) => ({
        id: String(f._id),
        family: f.family,
        displayName: f.displayName,
        fileUrl: f.fileUrl,
        supportedLanguages: f.supportedLanguages,
        weights: f.weights,
        embeddable: f.embeddable,
        category: f.category,
      })),
    })
  }),
)
