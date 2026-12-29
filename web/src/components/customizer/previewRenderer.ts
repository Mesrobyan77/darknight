import * as fabric from 'fabric'

import type { DesignObject } from '../../lib/design'
import type { PrintAreaSpec } from '../../lib/types'
import { maskUrl, outline } from '../../lib/garments'
import { buildFabricObject } from './fabricAdapter'

/**
 * Renders a flattened preview of one garment side.
 *
 * This runs off-screen and independently of the editor canvas, so a preview can be
 * produced for the side the customer is not currently looking at without switching the
 * view or disturbing their selection.
 *
 * The result is disposable. Production files are always rebuilt from the design JSON on
 * the server; this image exists purely so carts, orders and the account library have
 * something to show.
 */

const PREVIEW_WIDTH = 640
const GARMENT_RATIO = 1150 / 1000

export interface PreviewOptions {
  garmentUrl?: string
  objects: DesignObject[]
  printArea: PrintAreaSpec
  /** Background behind the garment. Transparent by default. */
  background?: string
  /** How wide to draw it, in pixels. A cart picture needs less than the 3D view. */
  width?: number
}

export async function renderPreview(options: PreviewOptions): Promise<string | undefined> {
  const { garmentUrl, objects, printArea } = options
  if (!garmentUrl && objects.length === 0) return undefined

  const width = options.width ?? PREVIEW_WIDTH
  const height = Math.round(width * GARMENT_RATIO)

  const element = document.createElement('canvas')
  element.width = width
  element.height = height

  const canvas = new fabric.StaticCanvas(element, {
    width,
    height,
    backgroundColor: options.background ?? 'transparent',
    enableRetinaScaling: false,
  })

  try {
    if (garmentUrl) {
      const garment = await fabric.FabricImage.fromURL(garmentUrl, { crossOrigin: 'anonymous' })
      garment.set({
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 0,
        scaleX: width / (garment.width || width),
        scaleY: height / (garment.height || height),
        selectable: false,
      })
      canvas.add(garment)
    }

    // The print area occupies a fixed percentage of the garment, so the artwork lands
    // exactly where it will be printed.
    const areaLeft = (printArea.placement.leftPct / 100) * width
    const areaTop = (printArea.placement.topPct / 100) * height
    const areaWidth = (printArea.placement.widthPct / 100) * width
    const scale = areaWidth / printArea.widthPx

    // Artwork is cut to the cloth, exactly as it is in the studio.
    const mask = maskUrl(garmentUrl)
    const clip = mask ? new fabric.FabricImage(await outline(mask)) : null
    clip?.set({
      originX: 'left',
      originY: 'top',
      left: 0,
      top: 0,
      scaleX: width / (clip.width || width),
      scaleY: height / (clip.height || height),
      absolutePositioned: true,
    })

    for (const object of [...objects].filter((o) => !o.hidden).sort((a, b) => a.zIndex - b.zIndex)) {
      const built = await buildFabricObject(object, { scale })
      if (!built) continue
      // Shift from print-area space into garment space.
      built.set({ left: (built.left ?? 0) + areaLeft, top: (built.top ?? 0) + areaTop })
      if (clip) built.clipPath = clip
      built.setCoords()
      canvas.add(built)
    }

    canvas.renderAll()
    return canvas.toDataURL({ format: 'png', multiplier: 1, quality: 0.92 })
  } catch {
    // A preview is a convenience. Failing to produce one must never block a save.
    return undefined
  } finally {
    void canvas.dispose()
  }
}
