import { Types } from 'mongoose'
import { DesignAsset } from '../../models/DesignAsset.js'
import { Font } from '../../models/Font.js'
import type { IDesign } from '../../models/Design.js'
import type { IProduct } from '../../models/Product.js'
import type { DesignSnapshot } from '../../models/OrderItem.js'
import { printAreaFor } from '../designs/designs.service.js'
import { collectAssetIds, collectFonts } from '../designs/designs.service.js'
import type { GarmentSide } from '../../types/enums.js'
import { DEFAULT_PROFILE } from '../../types/production.js'

/**
 * Freezes a design for production.
 *
 * The snapshot resolves every external reference at purchase time: asset storage keys and
 * vector markup are copied in, font metadata is captured, and the print geometry is taken
 * from the product as it exists now. Once frozen, nothing the customer or an admin later
 * edits can change what gets manufactured.
 */
export async function freezeDesign(
  design: IDesign & { _id: Types.ObjectId },
  product: Pick<IProduct, 'customization' | 'production'>,
): Promise<DesignSnapshot> {
  const objects = [...design.canvas.front.objects, ...design.canvas.back.objects]
  const assetIds = collectAssetIds(objects)
  const fontFamilies = collectFonts(objects)

  const [assetDocs, fontDocs] = await Promise.all([
    assetIds.length
      ? DesignAsset.find({ _id: { $in: assetIds.map((id) => new Types.ObjectId(id)) } })
          .select('+svgMarkup')
          .lean()
      : Promise.resolve([]),
    fontFamilies.length ? Font.find({ family: { $in: fontFamilies } }).lean() : Promise.resolve([]),
  ])

  const printAreas: DesignSnapshot['printAreas'] = {}
  for (const side of ['FRONT', 'BACK'] as GarmentSide[]) {
    const area = printAreaFor(product, side)
    if (area) {
      printAreas[side] = {
        widthPx: area.widthPx,
        heightPx: area.heightPx,
        widthMm: area.widthMm,
        heightMm: area.heightMm,
      }
    }
  }

  return {
    sourceDesignId: design._id,
    name: design.name,
    dpi: design.canvas.dpi ?? 300,
    front: {
      width: design.canvas.front.width,
      height: design.canvas.front.height,
      objects: structuredClone(design.canvas.front.objects),
    },
    back: {
      width: design.canvas.back.width,
      height: design.canvas.back.height,
      objects: structuredClone(design.canvas.back.objects),
    },
    printConfiguration: { ...design.printConfiguration },
    printAreas,
    assets: assetDocs.map((a) => ({
      assetId: a._id,
      storageKey: a.storageKey,
      mime: a.mime,
      kind: a.kind,
      width: a.width,
      height: a.height,
      svgMarkup: a.svgMarkup,
      checksum: a.checksum,
      originalKey: a.originalKey,
      hasTransparency: a.hasTransparency,
    })),
    fonts: fontDocs.map((f) => ({
      family: f.family,
      weights: f.weights,
      embeddable: f.embeddable,
      serverFile: f.serverFile,
    })),
    preview: { ...design.preview },
    frozenAt: new Date(),
    production: structuredClone({ ...DEFAULT_PROFILE, ...product.production }),
  }
}
