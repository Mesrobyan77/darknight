import * as fabric from 'fabric'
import type { DesignObject, PathDesignObject, ShapeDesignObject, TextDesignObject } from '../../lib/design'
import { capitals } from '../../lib/i18n'

/**
 * Bridge between the stored design model and the Fabric scene.
 *
 * The design model is authoritative and lives in PRODUCTION pixels at 300 DPI. Fabric
 * renders a scaled-down view. Every object is placed from its centre, because rotation in
 * the design model happens about the centre too — keeping both sides of the bridge on one
 * convention is what stops geometry drifting between the editor and the print file.
 */

export interface SceneContext {
  /** display pixels per production pixel. */
  scale: number
}

type FabricObject = fabric.FabricObject & { dnId?: string; dnType?: DesignObject['type']; dnSrc?: string }

/** Pieces whose side handles are always there. */
export const stretches = (object: DesignObject) => object.type === 'text' || object.type === 'shape'

/** Applies shared placement to a freshly built Fabric object. */
function place(target: FabricObject, object: DesignObject, ctx: SceneContext): void {
  const productionWidth = object.width * object.scaleX
  const productionHeight = object.height * object.scaleY

  const intrinsicWidth = target.width || 1
  const intrinsicHeight = target.height || 1

  target.set({
    originX: 'center',
    originY: 'center',
    left: (object.x + productionWidth / 2) * ctx.scale,
    top: (object.y + productionHeight / 2) * ctx.scale,
    angle: object.rotation,
    opacity: object.hidden ? 0 : object.opacity,
    flipX: Boolean(object.flipX),
    flipY: Boolean(object.flipY),
    selectable: !object.locked && !object.hidden,
    evented: !object.locked && !object.hidden,
    visible: !object.hidden,
  })

  // Text carries its size in fontSize, so it must not also be scaled.
  if (object.type !== 'text') {
    target.set({
      scaleX: (productionWidth * ctx.scale) / intrinsicWidth,
      scaleY: (productionHeight * ctx.scale) / intrinsicHeight,
    })
  } else {
    target.set({ scaleX: 1, scaleY: 1 })
  }

  target.dnId = object.id
  target.dnType = object.type
  target.setCoords()
}

/** Handle styling, shared by every object so selection feels like one tool. */
export function styleControls(target: fabric.FabricObject, stretch: boolean): void {
  target.set({
    borderColor: '#0e0f0c',
    cornerColor: '#ffffff',
    cornerStrokeColor: '#0e0f0c',
    cornerStyle: 'circle',
    // Generous handles so they remain usable with a fingertip.
    cornerSize: 14,
    touchCornerSize: 28,
    transparentCorners: false,
    borderScaleFactor: 1.5,
    padding: 2,
    rotatingPointOffset: 28,
  })
  // Words are re-wrapped by the side handles. A picture would only be pulled out of shape by them,
  // so there they come out when the customer unlocks its proportions.
  target.setControlsVisibility({ mt: false, mb: false, ml: stretch, mr: stretch })
}

/** Text drawn before its face arrives is measured in another one, and Fabric remembers that. */
export async function faceReady(object: TextDesignObject): Promise<void> {
  const css = object.fontWeight + ' 40px "' + object.fontFamily + '"'
  const text = object.uppercase ? capitals(object.text) : object.text
  if (document.fonts.check(css, text)) return
  await document.fonts.load(css, text).catch(() => undefined)
  fabric.cache.clearFontCache(object.fontFamily)
}

/** Builds the Fabric representation of one design object. */
export async function buildFabricObject(
  object: DesignObject,
  ctx: SceneContext,
): Promise<FabricObject | null> {
  let target: FabricObject | null = null

  switch (object.type) {
    case 'image': {
      if (!object.src) return null
      const image = await fabric.FabricImage.fromURL(object.src, { crossOrigin: 'anonymous' })
      target = image as FabricObject
      target.dnSrc = object.src
      break
    }

    case 'svg': {
      if (!object.markup) return null
      const parsed = await fabric.loadSVGFromString(object.markup)
      const objects = parsed.objects.filter(Boolean) as fabric.FabricObject[]
      if (objects.length === 0) return null
      // Grouping preserves the vector structure instead of flattening it to a bitmap.
      // An invisible sheet keeps the empty margins of the file, so it prints at the size shown here.
      const sheet = new fabric.Rect({ left: 0, top: 0, originX: 'left', originY: 'top', strokeWidth: 0, fill: 'transparent', width: Number(parsed.options.width) || 1, height: Number(parsed.options.height) || 1 })
      target = new fabric.Group(parsed.options.width ? [sheet, ...objects] : objects) as FabricObject
      break
    }

    case 'text': {
      await faceReady(object)
      target = buildText(object, ctx) as FabricObject
      break
    }

    case 'shape': {
      target = buildShape(object) as FabricObject
      break
    }

    case 'path': {
      target = new fabric.Path(object.d, {
        ...pathInk(object),
        strokeWidth: object.strokeWidth ?? 0,
      }) as FabricObject
      break
    }

    default:
      return null
  }

  if (!target) return null
  place(target, object, ctx)
  styleControls(target, stretches(object))
  return target
}

/** A canvas does not know the word "none": it would fill an open drawing with black, which the print does not. */
export const pathInk = (object: PathDesignObject) => ({ fill: object.fill === 'none' ? '' : object.fill, stroke: object.stroke })

function buildText(object: TextDesignObject, ctx: SceneContext): fabric.FabricObject {
  const content = object.uppercase ? capitals(object.text) : object.text

  return new fabric.Textbox(content, {
    fontFamily: object.fontFamily,
    // Rendered at display scale; the design model keeps the production value.
    fontSize: object.fontSize * ctx.scale,
    fontWeight: object.fontWeight,
    fill: object.fill,
    textAlign: object.textAlign,
    charSpacing: object.letterSpacing,
    lineHeight: object.lineHeight,
    stroke: object.stroke,
    strokeWidth: object.strokeWidth ?? 0,
    width: Math.max(40, object.width * object.scaleX * ctx.scale),
    splitByGrapheme: false,
    // Armenian shaping is handled by the browser text engine; nothing is transliterated.
    direction: 'ltr',
  })
}

function buildShape(object: ShapeDesignObject): fabric.FabricObject {
  const common = {
    fill: object.fill,
    stroke: object.stroke,
    strokeWidth: object.strokeWidth ?? 0,
    // Keep stroke weight visually constant when the shape is scaled.
    strokeUniform: true,
  }

  switch (object.shapeType) {
    case 'circle':
      return new fabric.Ellipse({ ...common, rx: 50, ry: 50 })
    case 'triangle':
      return new fabric.Triangle({ ...common, width: 100, height: 100 })
    case 'line':
      return new fabric.Rect({ ...common, width: 100, height: 6 })
    default:
      return new fabric.Rect({ ...common, width: 100, height: 100, rx: object.cornerRadius ?? 0 })
  }
}

/**
 * Reads a Fabric object back into design-model geometry.
 *
 * Text is special-cased: scaling a text box changes its font size rather than stretching
 * the glyphs, which is what keeps exported type crisp at any size.
 */
export function readGeometry(
  target: FabricObject,
  source: DesignObject,
  ctx: SceneContext,
): Partial<DesignObject> {
  const scaledWidth = target.getScaledWidth() / ctx.scale
  const scaledHeight = target.getScaledHeight() / ctx.scale

  const base = {
    x: target.left! / ctx.scale - scaledWidth / 2,
    y: target.top! / ctx.scale - scaledHeight / 2,
    rotation: Math.round(target.angle ?? 0),
    flipX: Boolean(target.flipX),
    flipY: Boolean(target.flipY),
  }

  if (source.type === 'text') {
    const textbox = target as fabric.Textbox
    const appliedScale = textbox.scaleX ?? 1

    return {
      ...base,
      width: scaledWidth,
      height: scaledHeight,
      scaleX: 1,
      scaleY: 1,
      // Absorb any handle scaling into the font size, then reset the transform.
      fontSize: Math.max(8, Math.round((textbox.fontSize! * appliedScale) / ctx.scale)),
    } as Partial<TextDesignObject>
  }

  return {
    ...base,
    scaleX: scaledWidth / source.width,
    scaleY: scaledHeight / source.height,
  }
}

/** Normalises a text object's transform after Fabric has applied handle scaling. */
export function normalizeTextScale(target: fabric.Textbox): void {
  const scaleX = target.scaleX ?? 1
  const scaleY = target.scaleY ?? 1
  if (scaleX === 1 && scaleY === 1) return

  target.set({
    fontSize: (target.fontSize ?? 16) * scaleY,
    width: (target.width ?? 100) * scaleX,
    scaleX: 1,
    scaleY: 1,
  })
  target.setCoords()
}

export type { FabricObject }
