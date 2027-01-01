import { z } from 'zod'
import { PLACED_REGIONS } from '../../types/production.js'

const hexColor = z
  .string()
  .regex(/^(#[0-9a-fA-F]{3,8}|transparent|none)$/, 'Colour must be a hex value')

const baseObject = {
  id: z.string().min(1).max(64),
  name: z.string().max(120).optional(),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
  scaleX: z.number().finite().positive().max(100),
  scaleY: z.number().finite().positive().max(100),
  rotation: z.number().finite().min(-360).max(360),
  opacity: z.number().min(0).max(1),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  originX: z.enum(['left', 'center', 'right']).optional(),
  originY: z.enum(['top', 'center', 'bottom']).optional(),
  zIndex: z.number().int().min(0).max(9999),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
  /** The part of the garment the customer put it on, when they said so. */
  region: z.enum(PLACED_REGIONS).optional(),
  /** The same mark on both sleeves' artwork keeps the two alike. */
  pair: z.string().max(64).optional(),
}

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid asset reference')

export const imageObjectSchema = z.object({
  ...baseObject,
  type: z.literal('image'),
  assetId: objectId,
  naturalWidth: z.number().positive().optional(),
  uncut: objectId.optional(),
  naturalHeight: z.number().positive().optional(),
})

export const svgObjectSchema = z.object({
  ...baseObject,
  type: z.literal('svg'),
  assetId: objectId,
  colorOverrides: z.record(z.string(), hexColor).optional(),
})

export const textObjectSchema = z.object({
  ...baseObject,
  type: z.literal('text'),
  // Armenian, English, Armlish, digits, punctuation and symbols all pass through unchanged.
  text: z.string().min(1).max(500),
  fontFamily: z.string().min(1).max(120),
  fontSize: z.number().positive().max(4000),
  fontWeight: z.string().max(12),
  fill: hexColor,
  textAlign: z.enum(['left', 'center', 'right', 'justify']),
  letterSpacing: z.number().min(-200).max(1000),
  lineHeight: z.number().min(0.5).max(5),
  uppercase: z.boolean().optional(),
  stroke: hexColor.optional(),
  strokeWidth: z.number().min(0).max(200).optional(),
})

export const shapeObjectSchema = z.object({
  ...baseObject,
  type: z.literal('shape'),
  shapeType: z.enum(['rectangle', 'circle', 'line', 'triangle']),
  fill: hexColor,
  stroke: hexColor.optional(),
  strokeWidth: z.number().min(0).max(400).optional(),
  cornerRadius: z.number().min(0).max(2000).optional(),
})

export const pathObjectSchema = z.object({
  ...baseObject,
  type: z.literal('path'),
  d: z.string().min(1).max(200_000),
  fill: hexColor,
  stroke: hexColor.optional(),
  strokeWidth: z.number().min(0).max(400).optional(),
})

/** Groups nest one level; deeper nesting is flattened by the editor before saving. */
export const groupObjectSchema = z.object({
  ...baseObject,
  type: z.literal('group'),
  children: z.array(
    z.discriminatedUnion('type', [imageObjectSchema, svgObjectSchema, textObjectSchema, shapeObjectSchema, pathObjectSchema]),
  ).max(100),
})

export const designObjectSchema = z.discriminatedUnion('type', [
  imageObjectSchema,
  svgObjectSchema,
  textObjectSchema,
  shapeObjectSchema,
  pathObjectSchema,
  groupObjectSchema,
])

export const designSideSchema = z.object({
  width: z.number().int().positive().max(20000),
  height: z.number().int().positive().max(20000),
  objects: z.array(designObjectSchema).max(200),
})

export const saveDesignSchema = z.object({
  productId: objectId,
  variantId: objectId,
  name: z.string().trim().min(1).max(120),
  canvas: z.object({
    unit: z.literal('PX').default('PX'),
    dpi: z.number().int().min(72).max(1200).default(300),
    front: designSideSchema,
    back: designSideSchema,
  }),
  printConfiguration: z.object({ front: z.boolean(), back: z.boolean() }),
  /** Data URL previews, rendered client-side. Disposable: production rebuilds from JSON. */
  preview: z
    .object({
      front: z.string().max(4_000_000).optional(),
      back: z.string().max(4_000_000).optional(),
    })
    .optional(),
})

export const updateDesignSchema = saveDesignSchema.partial().extend({
  name: z.string().trim().min(1).max(120).optional(),
})

export type SaveDesignInput = z.infer<typeof saveDesignSchema>
