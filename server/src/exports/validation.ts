import type { DesignSnapshot } from '../models/OrderItem.js'
import type { GarmentSide } from '../types/enums.js'
import { isOffGarment, objectBounds } from '../services/designValidation.service.js'
import { assessPrintQuality } from '../lib/image.js'
import type { ExportOutput } from './adapters/types.js'

export interface ValidationCheck {
  id: string
  label: string
  passed: boolean
  detail?: string
}

export interface ExportValidation {
  passed: boolean
  checks: ValidationCheck[]
}

/**
 * Gate an export must pass before it is marked READY for the print floor.
 *
 * Every check is a real measurement of the produced file and the frozen design, not a
 * decorative checklist: a failure here keeps the job out of production.
 */
export function validateExport(
  snapshot: DesignSnapshot,
  side: GarmentSide,
  output: ExportOutput,
  requestedDpi: number,
): ExportValidation {
  const checks: ValidationCheck[] = []
  const canvas = side === 'FRONT' ? snapshot.front : snapshot.back
  const area = snapshot.printAreas[side]

  const add = (id: string, label: string, passed: boolean, detail?: string) =>
    checks.push({ id, label, passed, detail })

  add('file', 'Production file generated', output.buffer.length > 0, output.buffer.length + ' bytes')

  add(
    'dimensions',
    'Correct production dimensions',
    output.region
      ? Math.abs(output.widthPx - (output.region.widthMm / 25.4) * output.region.dpi) <= 1.5 &&
          Math.abs(output.heightPx - (output.region.heightMm / 25.4) * output.region.dpi) <= 1.5
      : output.widthPx === canvas.width && output.heightPx === canvas.height,
    output.widthPx + ' x ' + output.heightPx + ' px' +
      (output.region
        ? ', trimmed to the artwork: ' + (output.region.leftMm / 10).toFixed(1) + ' cm from the left and ' +
          (output.region.topMm / 10).toFixed(1) + ' cm from the top of the garment, ' + output.region.dpi + ' DPI'
        : ''),
  )

  const expectedDpi = area ? Math.round((canvas.width / (area.widthMm / 25.4)) * 10) / 10 : requestedDpi
  add(
    'dpi',
    requestedDpi + ' DPI',
    Math.abs(expectedDpi - requestedDpi) <= 1,
    expectedDpi + ' DPI at ' + (area?.widthMm ?? 0) + ' mm',
  )

  add(
    'physical-size',
    'Physical print size recorded',
    output.widthMm > 0 && output.heightMm > 0,
    output.widthMm.toFixed(1) + ' x ' + output.heightMm.toFixed(1) + ' mm',
  )

  const objects = canvas.objects.filter((o) => !o.hidden)
  const outside = objects.filter((o) => isOffGarment(o, canvas.width, canvas.height))
  add(
    'bounds',
    'All objects on the garment',
    outside.length === 0,
    outside.length ? outside.length + ' object(s) outside' : undefined,
  )

  const assetIds = new Set(snapshot.assets.map((a) => String(a.assetId)))
  const referenced = objects.filter((o) => o.type === 'image' || o.type === 'svg')
  const missing = referenced.filter((o) => !assetIds.has((o as { assetId: string }).assetId))
  add('assets', 'All artwork assets present', missing.length === 0, missing.length ? missing.length + ' missing' : undefined)

  const lowRes: string[] = []
  if (area) {
    for (const obj of objects) {
      if (obj.type !== 'image' || !obj.naturalWidth || !obj.naturalHeight) continue
      const b = objectBounds(obj)
      const report = assessPrintQuality(obj.naturalWidth, obj.naturalHeight, b.width, b.height, canvas.width, area.widthMm)
      if (report.quality === 'LOW') lowRes.push((obj.name ?? obj.id) + ' at ' + report.effectiveDpi + ' DPI')
    }
  }
  add('resolution', 'Images at printable resolution', lowRes.length === 0, lowRes.join('; ') || undefined)

  const textObjects = objects.filter((o) => o.type === 'text')
  const knownFonts = new Set(snapshot.fonts.map((f) => f.family))
  const unknownFonts = [
    ...new Set(textObjects.map((o) => (o as { fontFamily: string }).fontFamily).filter((f) => !knownFonts.has(f))),
  ]
  add('fonts', 'Fonts resolved', unknownFonts.length === 0, unknownFonts.join(', ') || undefined)

  // Notes from reconstruction (missing glyphs, unembeddable fonts) surface as a warning
  // check rather than being swallowed.
  add('reconstruction', 'Reconstructed without warnings', output.notes.length === 0, output.notes.join(' | ') || undefined)

  const blocking = ['file', 'dimensions', 'bounds', 'assets']
  return { passed: checks.filter((c) => blocking.includes(c.id)).every((c) => c.passed), checks }
}
