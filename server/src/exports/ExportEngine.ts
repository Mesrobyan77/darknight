import { storage } from '../lib/storage/index.js'
import { badRequest } from '../lib/errors.js'
import { inTurn } from '../lib/inTurn.js'
import { createLogger } from '../lib/logger.js'
import type { DesignSnapshot } from '../models/OrderItem.js'
import type { ExportFormat, GarmentSide } from '../types/enums.js'
import { IllustratorExportAdapter } from './adapters/illustrator.adapter.js'
import { PdfExportAdapter } from './adapters/pdf.adapter.js'
import { PngExportAdapter } from './adapters/png.adapter.js'
import { SvgExportAdapter } from './adapters/svg.adapter.js'
import type { ExportAdapter, ExportOutput } from './adapters/types.js'
import { validateExport, type ExportValidation } from './validation.js'

const log = createLogger('exports')

export interface ExportOptions {
  dpi?: number
  textMode?: 'VECTOR_OUTLINES' | 'EDITABLE_TEXT'
  /** When set, the produced file is written to object storage and a URL is returned. */
  persist?: { prefix: string }
}

export interface ExportResult extends ExportOutput {
  validation: ExportValidation
  fileKey?: string
  fileUrl?: string
}

/**
 * Single entry point for producing any production file.
 *
 * Adapters are registered here and nothing else in the platform knows how a format is
 * made, which is what keeps the Illustrator path swappable without touching orders,
 * admin or the worker.
 */
export class ExportEngine {
  private readonly adapters = new Map<ExportFormat, ExportAdapter>()

  constructor() {
    for (const adapter of [
      new PngExportAdapter(),
      new SvgExportAdapter(),
      new PdfExportAdapter(),
      new IllustratorExportAdapter(),
    ]) {
      this.adapters.set(adapter.format, adapter)
    }
  }

  supports(format: ExportFormat): boolean {
    return this.adapters.has(format)
  }

  /** One file at a time: each holds whole pictures in memory, and two at once do not fit. */
  export(snapshot: DesignSnapshot, format: ExportFormat, side: GarmentSide, options: ExportOptions = {}): Promise<ExportResult> {
    return inTurn(() => this.produce(snapshot, format, side, options))
  }

  private async produce(
    snapshot: DesignSnapshot,
    format: ExportFormat,
    side: GarmentSide,
    options: ExportOptions,
  ): Promise<ExportResult> {
    const adapter = this.adapters.get(format)
    if (!adapter) throw badRequest('Export format ' + format + ' is not supported.')

    const hasArtwork = side === 'FRONT' ? snapshot.printConfiguration.front : snapshot.printConfiguration.back
    if (!hasArtwork) throw badRequest('This design has no artwork on the ' + side.toLowerCase() + '.')

    const dpi = options.dpi ?? snapshot.dpi ?? 300
    const started = Date.now()

    const output = await adapter.export({
      snapshot,
      side,
      dpi,
      textMode: options.textMode ?? 'VECTOR_OUTLINES',
    })

    const validation = validateExport(snapshot, side, output, dpi)

    let fileKey: string | undefined
    let fileUrl: string | undefined
    if (options.persist) {
      fileKey =
        options.persist.prefix +
        '/' + side.toLowerCase() +
        '-' + format.toLowerCase() +
        '-' + Date.now() +
        '.' + output.extension
      await storage().put(fileKey, output.buffer, { contentType: output.contentType, visibility: 'private' })
      fileUrl = storage().url(fileKey, 'private')
    }

    log.info(
      'exported ' + format + ' ' + side + ' in ' + (Date.now() - started) + 'ms (' +
        Math.round(output.buffer.length / 1024) + ' KB, valid=' + validation.passed + ')',
    )

    return { ...output, validation, fileKey, fileUrl }
  }
}

let engine: ExportEngine | null = null
export function exportEngine(): ExportEngine {
  if (!engine) engine = new ExportEngine()
  return engine
}
