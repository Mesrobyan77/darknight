import sharp from 'sharp'
import { reconstructSide, wordsOf } from './reconstruct.js'
import type { DesignSnapshot } from '../models/OrderItem.js'
import type { DesignObject } from '../types/design.js'

/** The picture is for looking at and measuring, not for printing: about a millimetre a pixel. */
const WIDTH = 900

export interface SheetElement {
  kind: DesignObject['type']
  /** The words of a text, so the operator knows which piece is meant. */
  text?: string
  /** It carries on from the other side of the garment. */
  wrap: boolean
  leftMm: number
  topMm: number
  widthMm: number
  heightMm: number
}

/**
 * One printed side as the print shop needs to see it: the artwork on the whole print area and,
 * for every piece, the box its ink really covers. Both come from the same frozen design and the
 * same reconstruction as the print files.
 */
export async function sheetSide(snapshot: DesignSnapshot, side: 'FRONT' | 'BACK') {
  const area = snapshot.printAreas[side]
  const canvas = side === 'FRONT' ? snapshot.front : snapshot.back
  const objects = canvas.objects.filter((o) => !o.hidden).sort((a, b) => a.zIndex - b.zIndex)
  if (!area || objects.length === 0) return null

  const height = Math.round((WIDTH * canvas.height) / canvas.width)
  const mmPerPx = area.widthMm / WIDTH

  const draw = async (only: DesignObject[]) => {
    const one = { ...canvas, objects: only }
    const { svg } = await reconstructSide(side === 'FRONT' ? { ...snapshot, front: one } : { ...snapshot, back: one }, side, {
      textMode: 'VECTOR_OUTLINES',
      embedAssets: true,
      // The sheet is a small drawing: full pictures only cost memory, once for every piece on it.
      sidePixels: 1_500_000,
    })
    const sized = svg.replace(/width="[^"]*" height="[^"]*" viewBox/, () => 'width="' + WIDTH + '" height="' + height + '" viewBox')
    return sharp(Buffer.from(sized, 'utf8'), { density: 72, unlimited: true }).resize(WIDTH, height, { fit: 'fill' }).ensureAlpha()
  }

  const elements: SheetElement[] = []
  for (const object of objects) {
    const { data } = await (await draw([object])).raw().toBuffer({ resolveWithObject: true })
    let left = WIDTH
    let top = height
    let right = -1
    let bottom = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < WIDTH; x++) {
        if (data[(y * WIDTH + x) * 4 + 3] < 24) continue
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        bottom = y
      }
    }
    if (right < 0) continue
    elements.push({
      kind: object.type,
      text: object.type === 'text' ? wordsOf(object) : undefined,
      wrap: object.id.endsWith('-wrap'),
      leftMm: left * mmPerPx,
      topMm: top * mmPerPx,
      widthMm: (right - left + 1) * mmPerPx,
      heightMm: (bottom - top + 1) * mmPerPx,
    })
  }

  const art = await (await draw(objects)).png().toBuffer()
  return { art: 'data:image/png;base64,' + art.toString('base64'), widthMm: area.widthMm, heightMm: area.heightMm, elements }
}
