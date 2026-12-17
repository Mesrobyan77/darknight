import { Schema, model, type Types } from 'mongoose'
import { SIZES, GARMENT_SIDES, type GarmentSide, type Size } from '../types/enums.js'

/**
 * A concrete purchasable unit: product + colour + size.
 *
 * Garment mockups live on the variant, not the product, because changing garment colour
 * must swap the actual garment photograph rather than tinting a canvas background.
 */
export interface IProductVariant {
  _id: Types.ObjectId
  productId: Types.ObjectId
  color: string
  colorHy: string
  colorHex: string
  size: Size
  sku: string
  price: number
  /** Optional per-variant surcharge over the product base price (e.g. XXL). */
  priceModifier: number
  /** Garment photography per side, keyed FRONT / BACK / SLEEVE. */
  mockups: Partial<Record<GarmentSide | 'SLEEVE', string>>
  /**
   * Where the print area sits on THIS colourway's photographs, as percentages of the photo.
   * Photographs differ in framing, so the product-level placement is only the default.
   */
  placements?: Partial<Record<GarmentSide, { topPct: number; leftPct: number; widthPct: number; heightPct: number }>>
  /** Lifestyle images shown on the product page for this colourway. */
  images: string[]
  weightGrams?: number
  active: boolean
  sortOrder: number
  createdAt: Date
  updatedAt: Date
}

const variantSchema = new Schema<IProductVariant>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    color: { type: String, required: true, trim: true },
    colorHy: { type: String, required: true, trim: true },
    colorHex: {
      type: String,
      required: true,
      match: [/^#[0-9a-fA-F]{6}$/, 'colorHex must be a 6 digit hex value'],
    },
    size: { type: String, enum: SIZES, required: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    priceModifier: { type: Number, default: 0 },
    mockups: { type: Map, of: String, default: undefined },
    placements: { type: Schema.Types.Mixed, default: undefined },
    images: { type: [String], default: [] },
    weightGrams: Number,
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
)

/** One row per product/colour/size combination. */
variantSchema.index({ productId: 1, color: 1, size: 1 }, { unique: true })
variantSchema.index({ productId: 1, active: 1, sortOrder: 1 })

export const ProductVariant = model<IProductVariant>('ProductVariant', variantSchema, 'productVariants')
export { GARMENT_SIDES }
