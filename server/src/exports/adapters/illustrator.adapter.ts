import { PdfExportAdapter } from './pdf.adapter.js'
import type { ExportFormat } from '../../types/enums.js'
import type { ExportOutput, ExportRequest } from './types.js'

/**
 * Adobe Illustrator deliverable.
 *
 * This runtime cannot write Adobe's proprietary native .ai container, and a renamed PNG or
 * SVG would be a lie that breaks in the print shop. Instead we produce a fully vector
 * PDF: Illustrator opens it natively with editable paths, separate objects and the correct
 * artboard size, and the file is labelled as the PDF it actually is.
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
        'A vector PDF that opens in Adobe Illustrator with editable shapes. Text is turned into outlines.',
      notes: [
        ...output.notes,
        'Open in Illustrator with File > Open. Shapes and outlined text are vector paths.',
      ],
    }
  }
}
