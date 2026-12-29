import { Schema, model, type Types } from 'mongoose'
import { PRODUCTION_STAGES, type ProductionStage } from '../types/enums.js'
import type { PrintStatus } from '../types/production.js'

/**
 * The shop-floor view of one order line: what must be printed, on which garment, with
 * which files, and how far through production it is.
 */
export interface IProductionJob {
  _id: Types.ObjectId
  orderId: Types.ObjectId
  orderItemId: Types.ObjectId
  orderNumber: string
  stage: ProductionStage
  priority: number
  quantity: number
  garment: { productName: string; color: string; colorHex: string; size: string; sku: string }
  sides: Array<{
    side: 'FRONT' | 'BACK'
    widthMm: number
    heightMm: number
    dpi: number
    /** Nothing stands in the way of making this side's files. */
    filesReady: boolean
  }>
  /** What the check of the print files found, and how many prints there are. Orders from before it have neither. */
  printStatus?: PrintStatus
  printFiles?: number
  assignedTo?: Types.ObjectId
  notes: Array<{ at: Date; authorId?: Types.ObjectId; authorLabel: string; text: string }>
  startedAt?: Date
  completedAt?: Date
  createdAt: Date
  updatedAt: Date
}

const productionJobSchema = new Schema<IProductionJob>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderItemId: { type: Schema.Types.ObjectId, ref: 'OrderItem', required: true, unique: true },
    orderNumber: { type: String, required: true, index: true },
    stage: { type: String, enum: PRODUCTION_STAGES, default: 'NEW', index: true },
    priority: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 1 },
    garment: {
      productName: { type: String, required: true },
      color: { type: String, required: true },
      colorHex: { type: String, required: true },
      size: { type: String, required: true },
      sku: { type: String, required: true },
    },
    sides: {
      type: [
        new Schema(
          {
            side: { type: String, enum: ['FRONT', 'BACK'], required: true },
            widthMm: Number,
            heightMm: Number,
            dpi: { type: Number, default: 300 },
            filesReady: { type: Boolean, default: false },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    printStatus: String,
    printFiles: Number,
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: {
      type: [
        new Schema(
          {
            at: { type: Date, default: () => new Date() },
            authorId: { type: Schema.Types.ObjectId, ref: 'User' },
            authorLabel: { type: String, required: true },
            text: { type: String, required: true, maxlength: 1000 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    startedAt: Date,
    completedAt: Date,
  },
  { timestamps: true },
)

productionJobSchema.index({ stage: 1, priority: -1, createdAt: 1 })

export const ProductionJob = model<IProductionJob>('ProductionJob', productionJobSchema, 'productionJobs')
