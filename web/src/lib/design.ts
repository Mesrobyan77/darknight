/**
 * Design object model — mirrors the server contract exactly.
 *
 * Geometry is stored in PRODUCTION pixels (300 DPI). The editor renders a scaled-down
 * view and converts on the way in and out, so nothing the customer sees is ever the
 * authoritative number: the stored design is always production-accurate.
 */

export type DesignSide = 'front' | 'back'
export type ShapeType = 'rectangle' | 'circle' | 'line' | 'triangle'

/** Parts of the garment a piece can be put on by name. Left and right are the wearer's. */
export type PlacedRegion = 'LEFT_SLEEVE' | 'RIGHT_SLEEVE' | 'LEFT_SIDE' | 'RIGHT_SIDE'

export interface BaseDesignObject {
  id: string
  type: 'image' | 'svg' | 'text' | 'shape' | 'path' | 'group'
  name?: string
  x: number
  y: number
  width: number
  height: number
  scaleX: number
  scaleY: number
  rotation: number
  opacity: number
  flipX?: boolean
  flipY?: boolean
  zIndex: number
  locked?: boolean
  hidden?: boolean
  /** Printed whole as its own piece on this part, also what goes round out of sight. */
  region?: PlacedRegion
  /** The same art on the other sleeve carries the same mark; the two change together. */
  pair?: string
}

export interface ImageDesignObject extends BaseDesignObject {
  type: 'image'
  assetId: string
  naturalWidth?: number
  naturalHeight?: number
  /** The same picture before its background was taken away. */
  uncut?: string
  /** Editor-only: the preview URL used for on-canvas rendering. Not persisted. */
  src?: string
}

export interface SvgDesignObject extends BaseDesignObject {
  type: 'svg'
  assetId: string
  colorOverrides?: Record<string, string>
  /** Editor-only: sanitized markup fetched once for rendering. Not persisted. */
  markup?: string
}

export interface TextDesignObject extends BaseDesignObject {
  type: 'text'
  text: string
  fontFamily: string
  fontSize: number
  fontWeight: string
  fill: string
  textAlign: 'left' | 'center' | 'right' | 'justify'
  letterSpacing: number
  lineHeight: number
  uppercase?: boolean
  stroke?: string
  strokeWidth?: number
}

export interface ShapeDesignObject extends BaseDesignObject {
  type: 'shape'
  shapeType: ShapeType
  fill: string
  stroke?: string
  strokeWidth?: number
  cornerRadius?: number
}

export interface PathDesignObject extends BaseDesignObject {
  type: 'path'
  d: string
  fill: string
  stroke?: string
  strokeWidth?: number
}

export type DesignObject =
  | ImageDesignObject
  | SvgDesignObject
  | TextDesignObject
  | ShapeDesignObject
  | PathDesignObject

/**
 * Strips editor-only fields before the design is sent to the server.
 *
 * `src` and `markup` exist purely so the canvas can render without a second fetch; the
 * asset id is the real reference, and production resolves it from storage.
 */
export function serializeObject(object: DesignObject): DesignObject {
  const clone = { ...object } as Record<string, unknown>
  delete clone.src
  delete clone.markup
  return clone as unknown as DesignObject
}

export function createId(): string {
  return 'obj_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

/** Axis-aligned bounding box after scale and rotation, in production pixels. */
export function objectBounds(object: DesignObject): { x: number; y: number; width: number; height: number } {
  const width = object.width * object.scaleX
  const height = object.height * object.scaleY
  const radians = (object.rotation * Math.PI) / 180

  if (!object.rotation) return { x: object.x, y: object.y, width, height }

  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  const rotatedWidth = width * cos + height * sin
  const rotatedHeight = width * sin + height * cos

  return {
    x: object.x + (width - rotatedWidth) / 2,
    y: object.y + (height - rotatedHeight) / 2,
    width: rotatedWidth,
    height: rotatedHeight,
  }
}

/**
 * Keeps an object on the garment.
 *
 * Artwork may be any size and may run past the edge, as an all-over print does. Only its
 * centre has to stay on the printable area, so nothing can be lost off the garment.
 */
export function constrainToPrintArea(
  object: DesignObject,
  canvasWidth: number,
  canvasHeight: number,
): DesignObject {
  const width = object.width * object.scaleX
  const height = object.height * object.scaleY
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max)
  // The part that came over from the other side may lie mostly off this one.
  if (object.id.endsWith('-wrap')) return object
  return {
    ...object,
    x: clamp(object.x + width / 2, canvasWidth) - width / 2,
    y: clamp(object.y + height / 2, canvasHeight) - height / 2,
  }
}

export type PrintQuality = 'EXCELLENT' | 'GOOD' | 'LOW'

export interface PrintQualityReport {
  quality: PrintQuality
  effectiveDpi: number
  printedWidthMm: number
  printedHeightMm: number
}

/**
 * Measures real print quality: source pixels spread over the millimetres the artwork
 * will actually occupy on the garment. This is the same calculation the server runs, so
 * the label the customer sees matches the one production enforces.
 */
export function assessPrintQuality(
  naturalWidthPx: number,
  naturalHeightPx: number,
  placedWidthPx: number,
  placedHeightPx: number,
  canvasWidthPx: number,
  canvasWidthMm: number,
): PrintQualityReport {
  const mmPerPx = canvasWidthMm / canvasWidthPx
  const printedWidthMm = placedWidthPx * mmPerPx
  const printedHeightMm = placedHeightPx * mmPerPx

  const printedWidthInches = printedWidthMm / 25.4
  const effectiveDpi = printedWidthInches > 0 ? naturalWidthPx / printedWidthInches : 0

  return {
    quality: effectiveDpi >= 280 ? 'EXCELLENT' : effectiveDpi >= 150 ? 'GOOD' : 'LOW',
    effectiveDpi: Math.round(effectiveDpi),
    printedWidthMm: Math.round(printedWidthMm * 10) / 10,
    printedHeightMm: Math.round(printedHeightMm * 10) / 10,
  }
}

/** Default label for a newly added object, shown in the layer list. */
export function defaultName(object: DesignObject): string {
  switch (object.type) {
    case 'text':
      return object.text.slice(0, 24) || 'Text'
    case 'image':
      return 'Image'
    case 'svg':
      return 'Vector'
    case 'shape':
      return object.shapeType.charAt(0).toUpperCase() + object.shapeType.slice(1)
    case 'path':
      return 'Path'
    default:
      return 'Layer'
  }
}

/** Black or white ink, whichever stands out more on a garment of this colour. */
export function inkFor(garmentHex: string | undefined): '#0b0b0b' | '#ffffff' {
  const hex = /^#?([0-9a-f]{6})$/i.exec(garmentHex ?? '')?.[1]
  if (!hex) return '#0b0b0b'
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Contrast against white versus against near-black.
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.0533 ? '#ffffff' : '#0b0b0b'
}

/** Words or a drawing in nearly the colour of the cloth. */
export function hardToSee(object: DesignObject, garmentHex?: string): boolean {
  if (!garmentHex || object.hidden || !['text', 'shape', 'path'].includes(object.type)) return false
  const ink = object.type === 'path' && object.stroke ? object.stroke : (object as { fill?: string }).fill
  const rgb = (hex?: string) => (/^#[0-9a-f]{6}$/i.test(hex ?? '') ? [1, 3, 5].map((at) => parseInt(hex!.slice(at, at + 2), 16)) : null)
  const [a, b] = [rgb(ink), rgb(garmentHex)]
  return Boolean(a && b && Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) < 48)
}
