import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { drawPdf } from './adapters/pdf.adapter.js'
import { rasterise } from './adapters/png.adapter.js'
import { reconstructSide } from './reconstruct.js'
import type { RegionPlan } from './regions.js'

export type RegionFormat = 'PNG' | 'TIFF' | 'PDF' | 'SVG'

export interface RegionFile {
  widthPx: number
  heightPx: number
  /** What the raster really has; below the wish only when the page is too large for the server. */
  ppi: number
  notes: string[]
}

export const pixels = (mm: number, ppi: number) => Math.max(1, Math.round((mm / 25.4) * ppi))

/** A whole garment front at 300 to the inch is 62 million; drawing it goes strip by strip. */
const MAX_PIXELS = 70_000_000
/** The drawing library cannot hold a longer edge. */
const MAX_EDGE = 30_000

export function possiblePpi(plan: Pick<RegionPlan, 'widthMm' | 'heightMm'>, wanted: number): number {
  const inches = (plan.widthMm / 25.4) * (plan.heightMm / 25.4)
  return Math.min(wanted, Math.floor(Math.sqrt(MAX_PIXELS / inches)), Math.floor((MAX_EDGE * 25.4) / Math.max(plan.widthMm, plan.heightMm)))
}

/**
 * Writes one part of the garment as a print file. The page is exactly the artwork's real size,
 * and only artwork is on it: no photograph, no shadow, no guides.
 */
export async function writeRegion(plan: RegionPlan, format: RegionFormat, file: string, options: { ppi: number; mirrored?: boolean }): Promise<RegionFile> {
  const pictures = new Map<string, { mime: string; buffer: Buffer }>()
  const frame = { ...plan.frame, title: plan.name, mirrored: options.mirrored }
  const drawn = await reconstructSide(plan.snapshot, plan.side, {
    textMode: 'VECTOR_OUTLINES',
    embedAssets: true,
    ...(format === 'SVG' ? {} : { pictures }),
    frame,
  })
  const ppi = format === 'PNG' || format === 'TIFF' ? possiblePpi(plan, options.ppi) : options.ppi
  const [widthPx, heightPx] = [pixels(plan.widthMm, ppi), pixels(plan.heightMm, ppi)]

  if (format === 'SVG') await writeFile(file, drawn.svg)
  else if (format === 'PDF') {
    await writeFile(
      file,
      await drawPdf({
        drawn,
        frame,
        pictures,
        widthMm: plan.widthMm,
        heightMm: plan.heightMm,
        title: plan.name,
        subject: plan.widthMm.toFixed(1) + ' x ' + plan.heightMm.toFixed(1) + ' mm',
        keywords: [plan.name, { raster: 'contains only pictures', vector: 'contains only vector shapes', mixed: 'contains pictures and vector shapes' }[plan.content]],
      }),
    )
  } else {
    const svg = drawn.svg.replace(/width="[^"]*" height="[^"]*" viewBox/, () => 'width="' + widthPx + '" height="' + heightPx + '" preserveAspectRatio="none" viewBox')
    await rasterise(svg, pictures, async (image) => {
      const sized = image.ensureAlpha().withMetadata({ density: ppi })
      const made = await (format === 'PNG' ? sized.png({ compressionLevel: 6 }) : sized.tiff({ compression: 'deflate', predictor: 'horizontal', xres: ppi / 25.4, yres: ppi / 25.4 })).toFile(file)
      if (made.width !== widthPx || made.height !== heightPx) throw new Error('drew ' + made.width + 'x' + made.height + ' instead of ' + widthPx + 'x' + heightPx)
    })
  }
  return { widthPx, heightPx, ppi, notes: drawn.notes }
}

/** A small picture of the print file, for the admin's screen and the guide. */
export async function thumbnail(plan: RegionPlan, edge = 420): Promise<Buffer> {
  const { svg } = await reconstructSide(plan.snapshot, plan.side, {
    textMode: 'VECTOR_OUTLINES',
    embedAssets: true,
    sidePixels: 1_500_000,
    frame: { ...plan.frame, title: plan.name },
  })
  const scale = edge / Math.max(plan.widthMm, plan.heightMm)
  const [w, h] = [Math.max(1, Math.round(plan.widthMm * scale)), Math.max(1, Math.round(plan.heightMm * scale))]
  return sharp(Buffer.from(svg.replace(/width="[^"]*" height="[^"]*" viewBox/, () => 'width="' + w + '" height="' + h + '" preserveAspectRatio="none" viewBox')), { density: 72, unlimited: true })
    .resize(w, h, { fit: 'fill' })
    .png()
    .toBuffer()
}
