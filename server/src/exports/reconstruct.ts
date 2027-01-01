import { BRAND } from '../config/brand.js'
import type { DesignObject } from '../types/design.js'
import type { DesignSnapshot } from '../models/OrderItem.js'
import { faceFile, loadFont, measureText, outlineText, wrapLine } from './fontLoader.js'
import { storage } from '../lib/storage/index.js'
import { AppError } from '../lib/errors.js'
import { forPrint } from '../lib/image.js'
import { inlineSvg } from '../lib/svg.js'
import { pathBounds } from './pathBounds.js'
import { escapeRegex } from '../lib/regex.js'

export interface ReconstructOptions {
  /** VECTOR_OUTLINES converts text to paths; EDITABLE_TEXT keeps live <text> elements. */
  textMode: 'VECTOR_OUTLINES' | 'EDITABLE_TEXT'
  /** Embeds raster assets as data URIs so the file is self-contained. */
  embedAssets: boolean
  /** Given, pictures are not written into the SVG: each is put here and referred to as `asset:id`. */
  pictures?: Map<string, { mime: string; buffer: Buffer }>
  /** Pixels for all the pictures together, when what is drawn is only a small view. */
  sidePixels?: number
  /** Draws one part of the side instead of all of it. */
  frame?: Frame
}

/** A window on a printed side: which part, how large in reality, and where artwork is cut. */
export interface Frame {
  title: string
  x: number
  y: number
  width: number
  height: number
  widthMm: number
  heightMm: number
  mirrored?: boolean
  /** Definitions of the cut lines. */
  defs?: string
  /** Pieces that are cut, and the cut lines they pass through, by object id. */
  cuts?: Map<string, string[]>
}

export interface ReconstructResult {
  svg: string
  /** The same drawing bottom to top, without the cuts: each run of pieces with the cut lines it goes through. */
  slices: () => Array<{ cuts: string[]; svg: string }>
  widthPx: number
  heightPx: number
  /** Non-fatal observations recorded on the export job. */
  notes: string[]
  usedFonts: string[]
  outlinedText: boolean
}

const escapeXml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** The words as they are printed. The studio's `capitals()` must do the same. */
export const wordsOf = (o: { text: string; uppercase?: boolean }): string => (o.uppercase ? o.text.replace(/և/g, 'եվ').toLocaleUpperCase('hy-AM') : o.text)

const num = (v: number) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0)

/** Logical layer a given object belongs to, used to group the exported artwork. */
function layerOf(obj: DesignObject): string {
  switch (obj.type) {
    case 'image':
      return 'Images'
    case 'svg':
      return 'Vectors'
    case 'text':
      return 'Text'
    case 'path':
      return 'Paths'
    case 'group':
      return 'Groups'
    default:
      return 'Shapes'
  }
}

/**
 * Object placement convention, shared with the editor:
 * `x`/`y` is the unscaled top-left, `width`/`height` the unscaled box, `scaleX`/`scaleY`
 * multiply it, and rotation happens about the resulting centre.
 */
function transformFor(obj: DesignObject): { transform: string; w: number; h: number } {
  const w = obj.width * (obj.scaleX ?? 1)
  const h = obj.height * (obj.scaleY ?? 1)
  const cx = obj.x + w / 2
  const cy = obj.y + h / 2

  const parts = ['translate(' + num(cx) + ' ' + num(cy) + ')']
  if (obj.rotation) parts.push('rotate(' + num(obj.rotation) + ')')
  if (obj.flipX || obj.flipY) parts.push('scale(' + (obj.flipX ? -1 : 1) + ' ' + (obj.flipY ? -1 : 1) + ')')
  parts.push('translate(' + num(-w / 2) + ' ' + num(-h / 2) + ')')

  return { transform: parts.join(' '), w, h }
}

/**
 * Rebuilds a design side as a standards-compliant SVG document at full production size.
 *
 * This is the single source for every export format: PNG rasterizes it, PDF walks the same
 * scene, and the Illustrator package ships it. Vectors stay vectors and text can stay text,
 * so nothing is degraded to a screenshot along the way.
 */
export async function reconstructSide(
  snapshot: DesignSnapshot,
  side: 'FRONT' | 'BACK',
  options: ReconstructOptions,
): Promise<ReconstructResult> {
  const canvas = side === 'FRONT' ? snapshot.front : snapshot.back
  const notes: string[] = []
  const usedFonts = new Set<string>()
  let outlinedAny = false

  const assetMap = new Map(snapshot.assets.map((a) => [String(a.assetId), a]))
  const fontMap = new Map(snapshot.fonts.map((f) => [f.family, f]))

  const ordered = [...canvas.objects].filter((o) => !o.hidden).sort((a, b) => a.zIndex - b.zIndex)

  // Consecutive objects of the same kind share a layer group. Grouping follows z-order so
  // the printed stacking is preserved exactly while the file still reads as layers.
  const chunks: Array<{ layer: string; body: string[] }> = []
  const runs: Array<{ cuts: string[]; body: string[] }> = []
  const images: RenderContext['images'] = new Map()
  for (const obj of ordered) {
    const layer = layerOf(obj)
    const rendered = await renderObject(obj, { snapshot, side, images, assetMap, fontMap, options, notes, usedFonts })
    if (!rendered) continue
    if (rendered.outlined) outlinedAny = true

    const last = chunks[chunks.length - 1]
    const cuts = options.frame?.cuts?.get(obj.id) ?? []
    const run = runs.at(-1)
    if (run && run.cuts.join() === cuts.join()) run.body.push(rendered.markup)
    else runs.push({ cuts, body: [rendered.markup] })
    const markup = cuts.reduce((inner, cut) => '<g clip-path="url(#' + cut + ')">' + inner + '</g>', rendered.markup)
    if (last && last.layer === layer) last.body.push(markup)
    else chunks.push({ layer, body: [markup] })
  }

  const layers = chunks
    .map(
      (c, i) =>
        '    <g id="' + side + '-' + c.layer + '-' + (i + 1) + '" data-layer="' + c.layer + '" inkscape:label="' + c.layer + '">\n' +
        c.body.map((b) => '      ' + b).join('\n') +
        '\n    </g>',
    )
    .join('\n')

  const area = snapshot.printAreas[side]
  const frame = options.frame
  const widthMm = frame?.widthMm ?? area?.widthMm ?? 0
  const heightMm = frame?.heightMm ?? area?.heightMm ?? 0
  const view = frame ? [frame.x, frame.y, frame.width, frame.height].map(num) : [0, 0, canvas.width, canvas.height]
  const title = frame?.title ?? side
  const moves = frame?.mirrored ? 'translate(' + num(2 * frame.x + frame.width) + ' 0) scale(-1 1)' : ''

  const page = (defs: string, body: string) =>
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
    'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ' +
    'width="' + (widthMm ? widthMm + 'mm' : canvas.width) + '" ' +
    'height="' + (heightMm ? heightMm + 'mm' : canvas.height) + '" ' +
    'viewBox="' + view.join(' ') + '">\n' +
    '  <title>' + escapeXml(snapshot.name) + ' - ' + title + '</title>\n' +
    '  <desc>' + BRAND + ' production artwork, ' + num(widthMm) + 'x' + num(heightMm) + ' mm.</desc>\n' +
    (defs ? '  <defs>' + defs + '</defs>\n' : '') +
    '  <g id="' + title.replace(/[^\w-]/g, '-') + '" inkscape:groupmode="layer" inkscape:label="' + title + '"' + (moves ? ' transform="' + moves + '"' : '') + '>\n' +
    body +
    '\n  </g>\n</svg>\n'

  return {
    svg: page(frame?.defs ?? '', layers),
    slices: () => runs.map((run) => ({ cuts: run.cuts, svg: page('', run.body.join('\n')) })),
    widthPx: canvas.width,
    heightPx: canvas.height,
    notes,
    usedFonts: [...usedFonts],
    outlinedText: outlinedAny,
  }
}

/**
 * Pixels of all the pictures on one side together. More did not fit in the 512 MB of the small
 * server while a file was being made; it is about an A3 sheet at 300 DPI.
 */
const SIDE_PIXELS = 17_000_000

interface RenderContext {
  /** Pictures of this side, each read and sized once however often it is placed. */
  images: Map<string, Promise<Awaited<ReturnType<typeof forPrint>>>>
  snapshot: DesignSnapshot
  side: 'FRONT' | 'BACK'
  assetMap: Map<string, DesignSnapshot['assets'][number]>
  fontMap: Map<string, DesignSnapshot['fonts'][number]>
  options: ReconstructOptions
  notes: string[]
  usedFonts: Set<string>
}

async function sizedPicture(assetId: string, storageKey: string, ctx: RenderContext) {
  const { snapshot, side } = ctx
  const canvas = side === 'FRONT' ? snapshot.front : snapshot.back
  const widthMm = snapshot.printAreas[side]?.widthMm
  const pxPerUnit = widthMm ? ((widthMm / canvas.width) * snapshot.dpi) / 25.4 : 1

  const flat = (objects: DesignObject[]): DesignObject[] => objects.flatMap((o) => (o.type === 'group' ? flat(o.children) : [o]))
  const placed = flat(canvas.objects.filter((o) => !o.hidden)).filter((o) => o.type === 'image')
  const ids = new Set(placed.map((o) => (o as { assetId: string }).assetId))
  let needWidth = 1
  let needHeight = 1
  for (const obj of placed) {
    if ((obj as { assetId: string }).assetId !== assetId) continue
    const { w, h } = transformFor(obj)
    needWidth = Math.max(needWidth, Math.abs(w) * pxPerUnit)
    needHeight = Math.max(needHeight, Math.abs(h) * pxPerUnit)
  }

  const picture = await forPrint(await storage().get(storageKey), {
    needWidth,
    needHeight,
    maxPixels: (ctx.options.sidePixels ?? SIDE_PIXELS) / Math.max(1, ids.size),
  })
  if (picture.reduced && !ctx.options.sidePixels) ctx.notes.push('A picture is placed at ' + picture.width + 'x' + picture.height + ' pixels in this file.')
  return picture
}

async function renderObject(
  obj: DesignObject,
  ctx: RenderContext,
): Promise<{ markup: string; outlined: boolean } | null> {
  const { transform, w, h } = transformFor(obj)
  const opacity = obj.opacity ?? 1
  const attrs =
    'id="' + escapeXml(obj.id) + '"' +
    ' transform="' + transform + '"' +
    (opacity < 1 ? ' opacity="' + num(opacity) + '"' : '') +
    (obj.name ? ' inkscape:label="' + escapeXml(obj.name) + '"' : '')

  switch (obj.type) {
    case 'image': {
      const asset = ctx.assetMap.get(obj.assetId)
      if (!asset) {
        ctx.notes.push('Image asset ' + obj.assetId + ' was missing and has been omitted.')
        return null
      }
      let href = storage().url(asset.storageKey, 'private')
      if (ctx.options.embedAssets) {
        try {
          let ready = ctx.images.get(obj.assetId)
          if (!ready) {
            ready = sizedPicture(obj.assetId, asset.storageKey, ctx)
            ctx.images.set(obj.assetId, ready)
          }
          const image = await ready
          if (ctx.options.pictures) {
            href = 'asset:' + obj.assetId
            ctx.options.pictures.set(href, image)
          } else href = 'data:' + image.mime + ';base64,' + image.buffer.toString('base64')
        } catch (err) {
          // A print file with a hole in it is worse than none: the job fails and can be retried.
          throw new AppError(500, 'ASSET_UNREADABLE', 'A picture in this design could not be read: ' + (err as Error).message)
        }
      }
      return {
        markup:
          '<g ' + attrs + '><image x="0" y="0" width="' + num(w) + '" height="' + num(h) +
          '" preserveAspectRatio="none" xlink:href="' + href + '"/></g>',
        outlined: false,
      }
    }

    case 'svg': {
      const asset = ctx.assetMap.get(obj.assetId)
      if (!asset?.svgMarkup) {
        ctx.notes.push('Vector asset ' + obj.assetId + ' had no stored markup and has been omitted.')
        return null
      }
      // Vectors are re-nested rather than rasterized, so they stay editable downstream.
      const source = applyColorOverrides(asset.svgMarkup, (obj as { colorOverrides?: Record<string, string> }).colorOverrides)
      const inlined = inlineSvg(source, obj.id.replace(/[^\w-]/g, '') + '-', w, h)
      return {
        markup: '<g ' + attrs + '>' + inlined + '</g>',
        outlined: false,
      }
    }

    case 'text':
      return renderText(obj, ctx, attrs, w, h)

    case 'shape': {
      const fill = obj.fill ?? '#000000'
      const stroke = obj.stroke ? ' stroke="' + obj.stroke + '" stroke-width="' + num(obj.strokeWidth ?? 1) + '"' : ''
      let shape: string
      switch (obj.shapeType) {
        case 'circle':
          shape = '<ellipse cx="' + num(w / 2) + '" cy="' + num(h / 2) + '" rx="' + num(w / 2) + '" ry="' + num(h / 2) + '" fill="' + fill + '"' + stroke + '/>'
          break
        case 'line':
          shape = '<line x1="0" y1="' + num(h / 2) + '" x2="' + num(w) + '" y2="' + num(h / 2) + '" stroke="' + (obj.stroke ?? fill) + '" stroke-width="' + num(obj.strokeWidth ?? h) + '"/>'
          break
        case 'triangle':
          shape = '<polygon points="' + num(w / 2) + ',0 ' + num(w) + ',' + num(h) + ' 0,' + num(h) + '" fill="' + fill + '"' + stroke + '/>'
          break
        default:
          shape = '<rect x="0" y="0" width="' + num(w) + '" height="' + num(h) + '"' +
            (obj.cornerRadius ? ' rx="' + num(obj.cornerRadius) + '"' : '') + ' fill="' + fill + '"' + stroke + '/>'
      }
      return { markup: '<g ' + attrs + '>' + shape + '</g>', outlined: false }
    }

    case 'path': {
      // Path data has its own units: the drawn shape is fitted to the object's box, as in the editor.
      const box = pathBounds(obj.d)
      const sx = box.width ? w / box.width : 1
      const sy = box.height ? h / box.height : 1
      const stroke = obj.stroke ? ' stroke="' + obj.stroke + '" stroke-width="' + num(obj.strokeWidth ?? 1) + '"' : ''
      return {
        markup:
          '<g ' + attrs + '><path transform="scale(' + num(sx) + ' ' + num(sy) + ') translate(' + num(-box.x) + ' ' + num(-box.y) + ')" d="' + escapeXml(obj.d) +
          '" fill="' + (obj.fill ?? 'none') + '"' + stroke + '/></g>',
        outlined: false,
      }
    }

    case 'group': {
      const parts: string[] = []
      let outlined = false
      for (const child of [...obj.children].sort((a, b) => a.zIndex - b.zIndex)) {
        const rendered = await renderObject(child, ctx)
        if (rendered) {
          parts.push(rendered.markup)
          outlined = outlined || rendered.outlined
        }
      }
      return { markup: '<g ' + attrs + '>' + parts.join('') + '</g>', outlined }
    }

    default:
      return null
  }
}

/**
 * Renders a text object.
 *
 * With a font file available the string becomes true outlines, which is what production
 * needs. Without one the text is emitted as live text carrying its family and metrics, and
 * a note records that the face must be supplied. It is never swapped for another font.
 */
function renderText(
  obj: Extract<DesignObject, { type: 'text' }>,
  ctx: RenderContext,
  attrs: string,
  w: number,
  h: number,
): { markup: string; outlined: boolean } {
  ctx.usedFonts.add(obj.fontFamily)

  const content = wordsOf(obj)
  const registry = ctx.fontMap.get(obj.fontFamily)
  // The same measurements the studio's text box uses (Fabric): size comes from fontSize alone,
  // spacing is in thousandths of it, and the block of lines is centred on the object.
  const fontSize = obj.fontSize
  const letterSpacing = ((obj.letterSpacing ?? 0) / 1000) * fontSize
  const line = fontSize * 1.13
  const lineHeight = line * (obj.lineHeight ?? 1.16)

  const face = loadFont(faceFile(obj.fontFamily, obj.fontWeight, registry?.serverFile))
  const raw = content.split('\n')
  // A word wider than the box widens the box, about its centre.
  const box = face ? Math.max(w, ...raw.flatMap((l) => l.split(/[ \t\r]/)).map((word) => measureText(face, word, fontSize, letterSpacing))) : w
  const lines = face ? raw.flatMap((l) => wrapLine(face, l, box, fontSize, letterSpacing)) : raw
  const left = (w - box) / 2
  const firstBaseline = h / 2 - ((lines.length - 1) * lineHeight + line) / 2 + line * (1 - 0.222)

  const font = ctx.options.textMode === 'VECTOR_OUTLINES' ? face : null

  if (font) {
    const paths: string[] = []
    const missing = new Set<string>()

    lines.forEach((text, index) => {
      if (!text) return
      const outline = outlineText(font, text, fontSize, letterSpacing)
      const offsetX = left + (obj.textAlign === 'center' ? (box - outline.width) / 2 : obj.textAlign === 'right' ? box - outline.width : 0)
      outline.missingGlyphs.forEach((c) => missing.add(c))
      paths.push(
        '<path transform="translate(' + num(offsetX) + ' ' + num(firstBaseline + index * lineHeight) + ')" d="' + outline.d + '" fill="' + obj.fill + '"' +
          (obj.stroke ? ' stroke="' + obj.stroke + '" stroke-width="' + num(obj.strokeWidth ?? 0) + '"' : '') +
          '/>',
      )
    })

    if (missing.size) {
      ctx.notes.push('No font here can draw: ' + [...missing].join(' ') + '. Those characters are left out of the print.')
    }
    return { markup: '<g ' + attrs + ' data-text="' + escapeXml(content) + '">' + paths.join('') + '</g>', outlined: true }
  }

  if (ctx.options.textMode === 'VECTOR_OUTLINES') {
    ctx.notes.push(
      'No embeddable font file is available for "' + obj.fontFamily + '", so this text was exported as live text. Supply the font when printing.',
    )
  }

  const anchor = obj.textAlign === 'center' ? 'middle' : obj.textAlign === 'right' ? 'end' : 'start'
  const anchorX = left + (obj.textAlign === 'center' ? box / 2 : obj.textAlign === 'right' ? box : 0)
  const tspans = lines
    .map(
      (line, i) =>
        '<tspan x="' + num(anchorX) + '" dy="' + (i === 0 ? num(firstBaseline) : num(lineHeight)) + '">' + escapeXml(line) + '</tspan>',
    )
    .join('')

  return {
    markup:
      '<g ' + attrs + '><text x="' + num(anchorX) + '" y="0" font-family="' + escapeXml(obj.fontFamily) + '" font-size="' + num(fontSize) +
      '" font-weight="' + escapeXml(obj.fontWeight) + '" fill="' + obj.fill + '" text-anchor="' + anchor +
      '" letter-spacing="' + num(letterSpacing) + '" xml:space="preserve">' + tspans + '</text></g>',
    outlined: false,
  }
}

/** Strips the outer <svg> wrapper so stored vector markup can be nested into the scene. */
/** Applies the editor's per-instance recolouring without mutating the stored asset. */
function applyColorOverrides(markup: string, overrides?: Record<string, string>): string {
  if (!overrides || Object.keys(overrides).length === 0) return markup
  let out = markup
  for (const [from, to] of Object.entries(overrides)) {
    if (!/^#[0-9a-fA-F]{3,8}$/.test(from) || !/^#[0-9a-fA-F]{3,8}$/.test(to)) continue
    out = out.replace(new RegExp(escapeRegex(from), 'gi'), to)
  }
  return out
}
