import { Schema, model, type Types } from 'mongoose'
import type { DesignObject } from '../types/design.js'
import type { GarmentSide, Size } from '../types/enums.js'
import type { ProductionProfile } from '../types/production.js'
import type { PhotoCut } from '../exports/regions.js'

/**
 * Frozen copy of a design at the moment of purchase.
 *
 * Later edits to the customer's saved design, to the product, its price, its fonts or its
 * assets must never alter what production manufactures for an existing order.
 */
export interface DesignSnapshot {
  sourceDesignId: Types.ObjectId
  name: string
  dpi: number
  front: { width: number; height: number; objects: DesignObject[] }
  back: { width: number; height: number; objects: DesignObject[] }
  printConfiguration: { front: boolean; back: boolean }
  /** Print area geometry copied from the product at purchase time. */
  printAreas: Partial<
    Record<
      GarmentSide,
      {
        widthPx: number
        heightPx: number
        widthMm: number
        heightMm: number
        /** Where the box sat on the photograph when the order was placed, for the print shop's sheet. */
        placement?: { topPct: number; leftPct: number; widthPct: number; heightPct: number }
        garmentUrl?: string
        /** Where the sleeves, the hood and the edge of the cloth are on that photograph. */
        cut?: PhotoCut
      }
    >
  >
  /** Asset metadata resolved at purchase time, so production never chases dangling refs. */
  assets: Array<{
    assetId: Types.ObjectId
    storageKey: string
    mime: string
    kind: 'RASTER' | 'VECTOR'
    width: number
    height: number
    svgMarkup?: string
    /** Absent on orders from before 30 December 2026. */
    checksum?: string
    /** The file as the customer sent it, when the working copy differs. */
    originalKey?: string
    hasTransparency?: boolean
  }>
  fonts: Array<{ family: string; weights: string[]; embeddable: boolean; serverFile?: string }>
  preview: { front?: string; back?: string }
  frozenAt: Date
  /** How the garment was to be made when it was ordered. */
  production?: ProductionProfile
}

export interface EnhancedPicture {
  assetId: string
  storageKey: string
  mime: string
  width: number
  height: number
  factor: number
  /** Made larger by calculation only; no detail is added. */
  method: 'RESAMPLED'
  /** Printed instead of the original. */
  use: boolean
  at: Date
  by: string
}

export interface ItemProduction {
  enhanced?: EnhancedPicture[]
  approval?: { at: Date; by: string; findings: string[] }
}

export interface IOrderItem {
  _id: Types.ObjectId
  orderId: Types.ObjectId
  productId: Types.ObjectId
  variantId: Types.ObjectId
  /** Immutable product/variant description, independent of future catalogue edits. */
  snapshot: {
    productName: string
    productNameHy: string
    productSlug: string
    productType: string
    color: string
    colorHy: string
    colorHex: string
    size: Size
    sku: string
    image?: string
  }
  quantity: number
  unitGarmentPrice: number
  unitPrintPrice: number
  unitPrice: number
  lineTotal: number
  printConfiguration: { front: boolean; back: boolean }
  premiumPrint: boolean
  designSnapshot?: DesignSnapshot
  /** What the shop decided about printing it. The frozen design itself never changes. */
  production?: ItemProduction
  createdAt: Date
  updatedAt: Date
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant', required: true, index: true },
    snapshot: {
      productName: { type: String, required: true },
      productNameHy: { type: String, required: true },
      productSlug: { type: String, required: true },
      productType: { type: String, required: true },
      color: { type: String, required: true },
      colorHy: { type: String, required: true },
      colorHex: { type: String, required: true },
      size: { type: String, required: true },
      sku: { type: String, required: true },
      image: String,
    },
    quantity: { type: Number, required: true, min: 1 },
    unitGarmentPrice: { type: Number, required: true, min: 0 },
    unitPrintPrice: { type: Number, required: true, min: 0, default: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    printConfiguration: {
      front: { type: Boolean, default: false },
      back: { type: Boolean, default: false },
    },
    premiumPrint: { type: Boolean, default: false },
    designSnapshot: { type: Schema.Types.Mixed },
    production: { type: Schema.Types.Mixed },
  },
  { timestamps: true, minimize: false },
)

export const OrderItem = model<IOrderItem>('OrderItem', orderItemSchema, 'orderItems')
