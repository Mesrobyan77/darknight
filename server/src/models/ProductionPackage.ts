import { Schema, model, type Types } from 'mongoose'
import type { PrintStatus } from '../types/production.js'

/**
 * One ZIP of print files made for an order. The record stays for good; the file itself lives on
 * the server's disk for a while and is made again from the frozen order when it is gone.
 */
export interface IProductionPackage {
  _id: Types.ObjectId
  orderId: Types.ObjectId
  orderNumber: string
  /** Counts up within the order; an older one is never overwritten. */
  version: number
  options: Record<string, unknown>
  status: 'QUEUED' | 'BUILDING' | 'READY' | 'FAILED' | 'CANCELLED'
  progress: { done: number; total: number; step: string }
  printStatus?: PrintStatus
  fileName?: string
  size?: number
  checksum?: string
  files?: Array<{ path: string; bytes: number; sha256: string }>
  /** Prints too large for the film that was asked for. */
  notOnFilm?: Array<{ item: number; region: string; side: string }>
  error?: string
  by: string
  finishedAt?: Date
  createdAt: Date
}

const schema = new Schema<IProductionPackage>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    orderNumber: { type: String, required: true },
    version: { type: Number, required: true },
    options: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ['QUEUED', 'BUILDING', 'READY', 'FAILED', 'CANCELLED'], default: 'QUEUED' },
    progress: { type: Schema.Types.Mixed, default: { done: 0, total: 1, step: '' } },
    printStatus: String,
    fileName: String,
    size: Number,
    checksum: String,
    files: { type: Schema.Types.Mixed },
    notOnFilm: { type: Schema.Types.Mixed },
    error: String,
    by: { type: String, required: true },
    finishedAt: Date,
  },
  { timestamps: true, minimize: false },
)
schema.index({ orderId: 1, version: -1 }, { unique: true })

export const ProductionPackage = model<IProductionPackage>('ProductionPackage', schema, 'productionPackages')
