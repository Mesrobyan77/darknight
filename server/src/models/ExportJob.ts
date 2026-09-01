import { Schema, model, type Types } from 'mongoose'
import {
  EXPORT_FORMATS,
  EXPORT_STATUSES,
  GARMENT_SIDES,
  type ExportFormat,
  type ExportStatus,
  type GarmentSide,
} from '../types/enums.js'

/**
 * One production file to be generated from a frozen design snapshot.
 *
 * `actualFormat` records what was really produced. When a native format cannot be
 * generated the job reports the true output rather than mislabelling the file.
 */
export interface IExportJob {
  _id: Types.ObjectId
  designId?: Types.ObjectId
  orderId?: Types.ObjectId
  orderItemId?: Types.ObjectId
  requestedFormat: ExportFormat
  actualFormat?: ExportFormat
  /** Set when the produced file is not the requested native format, with the reason. */
  formatNotice?: string
  side: GarmentSide
  status: ExportStatus
  fileKey?: string
  fileUrl?: string
  fileSize?: number
  widthPx?: number
  heightPx?: number
  widthMm?: number
  heightMm?: number
  dpi: number
  /** Validation report produced before the job is allowed to become COMPLETED. */
  validation?: {
    passed: boolean
    checks: Array<{ id: string; label: string; passed: boolean; detail?: string }>
  }
  attempts: number
  error?: string
  startedAt?: Date
  completedAt?: Date
  createdAt: Date
  updatedAt: Date
}

const exportJobSchema = new Schema<IExportJob>(
  {
    designId: { type: Schema.Types.ObjectId, ref: 'Design', index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    orderItemId: { type: Schema.Types.ObjectId, ref: 'OrderItem', index: true },
    requestedFormat: { type: String, enum: EXPORT_FORMATS, required: true },
    actualFormat: { type: String, enum: EXPORT_FORMATS },
    formatNotice: String,
    side: { type: String, enum: GARMENT_SIDES, required: true },
    status: { type: String, enum: EXPORT_STATUSES, default: 'QUEUED', index: true },
    fileKey: String,
    fileUrl: String,
    fileSize: Number,
    widthPx: Number,
    heightPx: Number,
    widthMm: Number,
    heightMm: Number,
    dpi: { type: Number, default: 300 },
    validation: { type: Schema.Types.Mixed },
    attempts: { type: Number, default: 0 },
    error: String,
    startedAt: Date,
    completedAt: Date,
  },
  { timestamps: true, minimize: false },
)

exportJobSchema.index({ status: 1, createdAt: 1 })
exportJobSchema.index({ orderItemId: 1, side: 1, requestedFormat: 1 })

export const ExportJob = model<IExportJob>('ExportJob', exportJobSchema, 'exportJobs')
