import { Types } from 'mongoose'
import { forbidden, notFound } from '../../lib/errors.js'
import { Design, type IDesign } from '../../models/Design.js'
import { DesignAsset } from '../../models/DesignAsset.js'
import type { IProduct, PrintAreaSpec } from '../../models/Product.js'
import { storage } from '../../lib/storage/index.js'
import { STAFF_ROLES, type GarmentSide, type UserRole } from '../../types/enums.js'
import type { DesignObject } from '../../types/design.js'
import { validateDesign, type DesignValidationResult } from '../../services/designValidation.service.js'

export interface Requester {
  auth?: { id: string; role: UserRole }
  guestToken?: string
}

/** Reads the print area for a side, tolerating both Map and plain-object storage shapes. */
export function printAreaFor(product: Pick<IProduct, 'customization'>, side: GarmentSide): PrintAreaSpec | undefined {
  const areas = product.customization?.printAreas
  if (!areas) return undefined
  if (areas instanceof Map) return areas.get(side) as PrintAreaSpec | undefined
  return (areas as Record<string, PrintAreaSpec>)[side]
}

/**
 * A design belongs to its creator. Guests own designs through an httpOnly guest cookie;
 * signed-in customers own them by user id. Staff may read any design for production, and
 * that access is explicit rather than incidental.
 */
export function assertCanAccessDesign(design: IDesign, req: Requester, mode: 'read' | 'write'): void {
  if (design.userId && req.auth && String(design.userId) === req.auth.id) return
  if (!design.userId && design.guestToken && design.guestToken === req.guestToken) return
  if (mode === 'read' && req.auth && STAFF_ROLES.includes(req.auth.role)) return
  throw forbidden('This design belongs to another account.')
}

export async function loadDesignForRequester(
  id: string,
  req: Requester,
  mode: 'read' | 'write' = 'read',
): Promise<IDesign & { _id: Types.ObjectId }> {
  if (!Types.ObjectId.isValid(id)) throw notFound('Design not found.')
  const design = await Design.findById(id).lean<IDesign & { _id: Types.ObjectId }>()
  if (!design) throw notFound('Design not found.')
  assertCanAccessDesign(design, req, mode)
  return design
}

/** Collects every asset id referenced anywhere in the design, including inside groups. */
export function collectAssetIds(objects: DesignObject[]): string[] {
  const ids: string[] = []
  const walk = (list: DesignObject[]) => {
    for (const o of list) {
      if (o.type === 'image' || o.type === 'svg') ids.push(o.assetId)
      if (o.type === 'group') walk(o.children)
    }
  }
  walk(objects)
  return [...new Set(ids)]
}

export function collectFonts(objects: DesignObject[]): string[] {
  const families: string[] = []
  const walk = (list: DesignObject[]) => {
    for (const o of list) {
      if (o.type === 'text') families.push(o.fontFamily)
      if (o.type === 'group') walk(o.children)
    }
  }
  walk(objects)
  return [...new Set(families)]
}

/** Persists a base64 preview to object storage and returns its URL. */
export async function storePreview(
  dataUrl: string | undefined,
  designId: string,
  side: GarmentSide,
): Promise<string | undefined> {
  if (!dataUrl?.startsWith('data:image/')) return undefined
  const match = dataUrl.match(/^data:(image\/(png|webp|jpeg));base64,(.+)$/)
  if (!match) return undefined

  const buffer = Buffer.from(match[3], 'base64')
  if (buffer.length > 3 * 1024 * 1024) return undefined

  const ext = match[2] === 'jpeg' ? 'jpg' : match[2]
  const key = `design-previews/${designId}/${side.toLowerCase()}-${Date.now()}.${ext}`
  await storage().put(key, buffer, { contentType: match[1], visibility: 'public' })
  return storage().url(key, 'public')
}

export async function runValidation(
  product: Pick<IProduct, 'customization'>,
  design: Pick<IDesign, 'canvas' | 'printConfiguration'>,
): Promise<DesignValidationResult> {
  return validateDesign(product, [
    {
      side: 'FRONT',
      canvas: design.canvas.front,
      printArea: printAreaFor(product, 'FRONT'),
      enabled: design.printConfiguration.front,
    },
    {
      side: 'BACK',
      canvas: design.canvas.back,
      printArea: printAreaFor(product, 'BACK'),
      enabled: design.printConfiguration.back,
    },
  ])
}

export function serializeDesign(design: IDesign & { _id: Types.ObjectId }) {
  return {
    id: String(design._id),
    productId: String(design.productId),
    variantId: String(design.variantId),
    name: design.name,
    status: design.status,
    canvas: design.canvas,
    printConfiguration: design.printConfiguration,
    preview: design.preview,
    fonts: design.fonts,
    createdAt: design.createdAt,
    updatedAt: design.updatedAt,
  }
}

export interface ResolvedDesignAsset {
  id: string
  kind: 'RASTER' | 'VECTOR'
  url: string
  previewUrl?: string
  width: number
  height: number
  /** Sanitized markup, present for vectors so they reopen as vectors. */
  markup?: string
}

/**
 * Resolves every asset a design references.
 *
 * Editor-only fields are stripped when a design is saved, so reopening one has to put the
 * artwork back. Vectors return their sanitized markup rather than a URL, which is what
 * keeps a reopened SVG editable as vector data instead of becoming a picture of itself.
 */
export async function resolveDesignAssets(design: Pick<IDesign, 'canvas'>): Promise<ResolvedDesignAsset[]> {
  const ids = collectAssetIds([...design.canvas.front.objects, ...design.canvas.back.objects])
  if (ids.length === 0) return []

  const assets = await DesignAsset.find({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } })
    .select('+svgMarkup')
    .lean()

  return assets.map((asset) => {
    const visibility = asset.isPublic ? 'public' : 'private'
    return {
      id: String(asset._id),
      kind: asset.kind,
      url: storage().url(asset.storageKey, visibility),
      previewUrl: asset.previewKey ? storage().url(asset.previewKey, visibility) : undefined,
      width: asset.width,
      height: asset.height,
      markup: asset.kind === 'VECTOR' ? asset.svgMarkup : undefined,
    }
  })
}
