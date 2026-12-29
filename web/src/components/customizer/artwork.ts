import * as fabric from 'fabric'

import type { DesignObject } from '../../lib/design'
import { createId } from '../../lib/design'
import type { HomeSpot } from '../../lib/garments'
import { uploadFile } from '../../lib/api'
import { ART, type Art, type Template } from '../../lib/art'

export * from '../../lib/art'

/** Height over width of the drawn shape, so nothing is ever stretched. */
export function pathRatio(d: string): number {
  const path = new fabric.Path(d)
  return path.width ? path.height / path.width : 1
}

const ARMENIAN_DISPLAY = 'Noto Sans Armenian Black'

export function artObject(art: Art, home: HomeSpot, ink: string, width = 0.6, x = 0, y = 0): DesignObject {
  const w = home.widthPx * width
  const h = w * pathRatio(art.d)
  return {
    id: createId(), type: 'path', name: art.hy, d: art.d, fill: ink, strokeWidth: 0,
    x: home.cx + x * home.widthPx - w / 2, y: home.cy + y * home.widthPx - h / 2,
    width: w, height: h, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, zIndex: 0,
  }
}

/** Lays a template out around the chest, each line sized to the width it should fill. */
export async function templateObjects(template: Template, home: HomeSpot, ink: string): Promise<DesignObject[]> {
  const measure = document.createElement('canvas').getContext('2d')!
  const objects: DesignObject[] = []
  for (const part of template.parts) {
    if ('art' in part) {
      const art = ART.find((a) => a.id === part.art)
      if (art) objects.push(artObject(art, home, ink, part.width, part.x ?? 0, part.y))
      continue
    }
    if ('image' in part) {
      const file = await (await fetch(part.image)).blob()
      const { asset } = await uploadFile<{ asset: { id: string; width: number; height: number; url: string; previewUrl?: string } }>(
        '/uploads/design-assets',
        new File([file], part.image.split('/').pop()!, { type: file.type }),
      )
      const width = home.widthPx * part.width
      const height = (width * asset.height) / asset.width
      objects.push({
        id: createId(), type: 'image', name: template.hy, assetId: asset.id, src: asset.previewUrl ?? asset.url,
        naturalWidth: asset.width, naturalHeight: asset.height,
        x: home.cx + (part.x ?? 0) * home.widthPx - width / 2, y: home.cy + part.y * home.widthPx - height / 2,
        width, height, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, zIndex: 0,
      } as DesignObject)
      continue
    }
    const family = part.font ?? ARMENIAN_DISPLAY
    const weight = part.font === 'Anton' ? '400' : '900'
    const css = weight + ' 100px "' + family + '"'
    await document.fonts.load(css, part.text).catch(() => undefined)
    measure.font = css
    const perEm = measure.measureText(part.text).width / 100
    const fontSize = Math.round(home.widthPx * Math.min(part.max ?? 0.26, part.fit / perEm))
    // Wider than the words, so a longer name still stays on one line.
    const width = Math.max(home.widthPx, fontSize * perEm * 1.15)
    const height = fontSize * 1.3
    objects.push({
      id: createId(), type: 'text', name: part.text, text: part.text, fontFamily: family, fontSize, fontWeight: weight,
      fill: ink, textAlign: 'center', letterSpacing: 0, lineHeight: 1.15, uppercase: false,
      x: home.cx - width / 2, y: home.cy + part.y * home.widthPx - height / 2,
      width, height, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, zIndex: 0,
    })
  }
  return objects
}
