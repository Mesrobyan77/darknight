import { Types } from 'mongoose'
import { DesignAsset } from '../models/DesignAsset.js'
import { Font } from '../models/Font.js'
import type { IProduct, PrintAreaSpec } from '../models/Product.js'
import type { DesignObject } from '../types/design.js'
import type { GarmentSide } from '../types/enums.js'
import { assessPrintQuality } from '../lib/image.js'

export interface ValidationIssue {
  severity: 'ERROR' | 'WARNING'
  code: string
  message: string
  messageHy: string
  side?: GarmentSide
  objectId?: string
}

export interface DesignValidationResult {
  valid: boolean
  issues: ValidationIssue[]
}

/** Axis-aligned bounding box of a transformed object, accounting for rotation. */
export function objectBounds(obj: DesignObject): { x: number; y: number; width: number; height: number } {
  const w = obj.width * (obj.scaleX ?? 1)
  const h = obj.height * (obj.scaleY ?? 1)
  const rad = ((obj.rotation ?? 0) * Math.PI) / 180

  if (!rad) return { x: obj.x, y: obj.y, width: w, height: h }

  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const rw = w * cos + h * sin
  const rh = w * sin + h * cos

  // Rotation happens about the object centre, so the box grows symmetrically.
  return { x: obj.x + (w - rw) / 2, y: obj.y + (h - rh) / 2, width: rw, height: rh }
}

/**
 * Artwork may run past the edge of the garment, like an all-over print does. It only has to
 * be placed on it: its centre must lie inside the area.
 */
export function isOffGarment(obj: DesignObject, width: number, height: number): boolean {
  const b = objectBounds(obj)
  // What carries on over a fold from the other side lies mostly off this one; some of it must be on.
  if (obj.id.endsWith('-wrap')) return b.x >= width || b.y >= height || b.x + b.width <= 0 || b.y + b.height <= 0
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  return cx < -0.5 || cy < -0.5 || cx > width + 0.5 || cy > height + 0.5
}

function flatten(objects: DesignObject[]): DesignObject[] {
  const out: DesignObject[] = []
  for (const o of objects) {
    out.push(o)
    if (o.type === 'group') out.push(...flatten(o.children))
  }
  return out
}

interface SideInput {
  side: GarmentSide
  canvas: { width: number; height: number; objects: DesignObject[] }
  printArea?: PrintAreaSpec
  enabled: boolean
}

/**
 * Validates a design against the product it will be printed on.
 *
 * This is the authoritative check. The editor performs the same constraints for immediate
 * feedback, but nothing reaches production or checkout without passing here.
 */
export async function validateDesign(
  product: Pick<IProduct, 'customization'>,
  sides: SideInput[],
): Promise<DesignValidationResult> {
  const issues: ValidationIssue[] = []
  const active = sides.filter((s) => s.enabled)

  if (active.length === 0) {
    issues.push({
      severity: 'ERROR',
      code: 'NO_PRINT_SIDE',
      message: 'Select at least one side to print.',
      messageHy: 'Դիր նկար կամ գրություն հագուստի գոնե մեկ կողմում։',
    })
  }

  const assetIds = new Set<string>()
  const fontFamilies = new Set<string>()

  for (const { side, canvas, printArea, enabled } of active) {
    const objects = flatten(canvas.objects).filter((o) => o.type !== 'group')

    if (enabled && objects.length === 0) {
      issues.push({
        severity: 'ERROR',
        code: 'EMPTY_SIDE',
        side,
        message: `The ${side.toLowerCase()} is marked for printing but has no artwork.`,
        messageHy: 'Այս կողմը նշված է տպագրության համար, բայց դատարկ է։',
      })
    }

    if (!printArea) {
      issues.push({
        severity: 'ERROR',
        code: 'NO_PRINT_AREA',
        side,
        message: `This product has no print area configured for the ${side.toLowerCase()}.`,
        messageHy: 'Այս հագուստի այս կողմում տպել հնարավոր չէ։',
      })
      continue
    }

    // Coordinates only mean something on the area they were drawn for.
    if (Math.abs(canvas.width - printArea.widthPx) > 1 || Math.abs(canvas.height - printArea.heightPx) > 1) {
      issues.push({
        severity: 'ERROR',
        code: 'OUTDATED_AREA',
        side,
        message: 'The studio has changed since this design was made. Open it in the studio and save it again.',
        messageHy: 'Ստուդիան փոխվել է այս դիզայնից հետո։ Բացիր այն ստուդիայում և նորից պահպանիր։',
      })
      continue
    }

    for (const obj of objects) {
      const b = objectBounds(obj)
      const outside = isOffGarment(obj, canvas.width, canvas.height)

      if (outside) {
        issues.push({
          severity: 'ERROR',
          code: 'OUTSIDE_PRINT_AREA',
          side,
          objectId: obj.id,
          message: `"${obj.name ?? obj.type}" is off the garment. Move it back.`,
          messageHy: 'Տարրը հագուստից դուրս է։ Տեղափոխիր այն հագուստի վրա։',
        })
      }

      if (b.width < 8 || b.height < 8) {
        issues.push({
          severity: 'WARNING',
          code: 'TOO_SMALL',
          side,
          objectId: obj.id,
          message: `"${obj.name ?? obj.type}" is too small to print reliably.`,
          messageHy: 'Տարրը չափազանց փոքր է որակյալ տպագրության համար։',
        })
      }

      if (obj.type === 'image') {
        assetIds.add(obj.assetId)
        if (obj.naturalWidth && obj.naturalHeight) {
          const report = assessPrintQuality(
            obj.naturalWidth,
            obj.naturalHeight,
            b.width,
            b.height,
            printArea.widthPx,
            printArea.widthMm,
          )
          const minDpi = product.customization?.pricingRules?.minimumDpi ?? 150
          if (report.effectiveDpi < minDpi) {
            issues.push({
              // The customer decides the size; they are told, not stopped.
              severity: 'WARNING',
              code: 'LOW_RESOLUTION',
              side,
              objectId: obj.id,
              message: `"${obj.name ?? 'Image'}" may print a little blurry at this size (${report.effectiveDpi} DPI).`,
              messageHy: 'Այս չափով նկարը կարող է մի փոքր մշուշոտ տպվել։',
            })
          }
        }
      }

      if (obj.type === 'svg') assetIds.add(obj.assetId)
      if (obj.type === 'text') fontFamilies.add(obj.fontFamily)
    }
  }

  if (assetIds.size > 0) {
    const found = await DesignAsset.find({ _id: { $in: [...assetIds].map((id) => new Types.ObjectId(id)) } })
      .select('_id')
      .lean()
    const foundSet = new Set(found.map((a) => String(a._id)))
    for (const id of assetIds) {
      if (!foundSet.has(id)) {
        issues.push({
          severity: 'ERROR',
          code: 'MISSING_ASSET',
          message: 'An uploaded image used in this design is no longer available. Please re-upload it.',
          messageHy: 'Դիզայնում օգտագործված պատկերը հասանելի չէ. Խնդրում ենք վերբեռնել կրկին.',
        })
      }
    }
  }

  if (fontFamilies.size > 0) {
    const fonts = await Font.find({ family: { $in: [...fontFamilies] }, isActive: true }).select('family').lean()
    const available = new Set(fonts.map((f) => f.family))
    for (const family of fontFamilies) {
      if (!available.has(family)) {
        issues.push({
          severity: 'ERROR',
          code: 'MISSING_FONT',
          message: `The font "${family}" is no longer available. Choose a different font for that text.`,
          messageHy: `"${family}" տառատեսակն այլևս հասանելի չէ. Ընտրեք այլ տառատեսակ.`,
        })
      }
    }
  }

  return { valid: !issues.some((i) => i.severity === 'ERROR'), issues }
}
