import { PdfExportAdapter } from './pdf.adapter.js'
import type { ExportFormat } from '../../types/enums.js'
import type { ExportOutput, ExportRequest } from './types.js'

/**
 * Adobe Illustrator deliverable: an `.ai` file.
 *
 * An .ai file has been a PDF inside since Illustrator 9, plus private data only Adobe can write.
 * Without that data Illustrator reads the PDF part: every shape stays an editable path, every
 * picture keeps its pixels, and the artboard has the real size. What is lost is only named
 * layers, so `actualFormat` still says PDF. PDF layers would not help: Illustrator ignores them.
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
      // With application/pdf some browsers would put .pdf back at the end of the name.
      contentType: 'application/illustrator',
      extension: 'ai',
      actualFormat: 'PDF',
      formatNotice: 'An Illustrator file (.ai) with a PDF inside: shapes are editable, text is turned into outlines.',
    }
  }
}
