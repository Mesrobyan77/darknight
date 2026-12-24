import type { DesignSnapshot } from '../../models/OrderItem.js'
import type { ExportFormat, GarmentSide } from '../../types/enums.js'

export interface ExportRequest {
  snapshot: DesignSnapshot
  side: GarmentSide
  /** Target resolution. Production defaults to 300. */
  dpi: number
  textMode: 'VECTOR_OUTLINES' | 'EDITABLE_TEXT'
}

export interface ExportOutput {
  buffer: Buffer
  contentType: string
  extension: string
  /** What was actually produced. Never a relabelled different format. */
  actualFormat: ExportFormat
  /** Explains any difference between the requested and produced format. */
  formatNotice?: string
  widthPx: number
  heightPx: number
  widthMm: number
  heightMm: number
  notes: string[]
  /** Set when the file holds only the artwork: where it sits on the garment, and its resolution. */
  region?: { leftMm: number; topMm: number; widthMm: number; heightMm: number; dpi: number }
}

export interface ExportAdapter {
  readonly format: ExportFormat
  export(request: ExportRequest): Promise<ExportOutput>
}
