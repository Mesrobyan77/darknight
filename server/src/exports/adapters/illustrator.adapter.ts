import { PdfExportAdapter } from './pdf.adapter.js'
import type { ExportFormat } from '../../types/enums.js'
import type { ExportOutput, ExportRequest } from './types.js'

/**
 * Adobe Illustrator deliverable.
 *
 * This runtime cannot write Adobe's proprietary native .ai container, and a renamed PNG or
 * SVG would be a lie that breaks in the print shop. Instead we produce a layered, fully
 * vector PDF: Illustrator opens it natively with editable paths, preserved layers and the
 * correct artboard size, and the file is labelled as the PDF it actually is.
 *
 * The adapter is deliberately replaceable. Connecting a real conversion service later
 * means swapping this class, with no change anywhere else in the export pipeline.
 */
export class IllustratorExportAdapter extends PdfExportAdapter {
  readonly format: ExportFormat = 'AI'

  constructor() {
    super()
    // Uncompressed content streams keep the vector data directly inspectable in Illustrator.
    this.illustratorMode = true
  }

  async export(request: ExportRequest): Promise<ExportOutput> {
    const output = await super.export({ ...request, textMode: 'VECTOR_OUTLINES' })

    return {
      ...output,
      actualFormat: 'PDF',
      formatNotice:
        'Delivered as a layered vector PDF, which Adobe Illustrator opens natively with editable paths. ' +
        'A native .ai container is not generated, and no file is relabelled to pretend otherwise.',
      notes: [
        ...output.notes,
        'Open in Illustrator with File > Open. Layers and outlined text are preserved as vector paths.',
      ],
    }
  }
}
