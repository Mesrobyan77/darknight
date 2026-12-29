import { Schema, model, type Types } from 'mongoose'
import type { ProductionProfile } from '../types/production.js'
import { PRODUCT_TYPES, GARMENT_SIDES, AUDIENCES, type Audience, type GarmentSide, type ProductType } from '../types/enums.js'

/**
 * Physical print specification for one garment side.
 *
 * `widthPx`/`heightPx` describe the PRODUCTION canvas at `dpi`; design object geometry is
 * stored in this coordinate space so exports never lose precision. `placement` positions
 * that canvas over the garment mockup image, expressed as percentages of the mockup box so
 * it stays correct at any rendered size.
 */
export interface PrintAreaSpec {
  widthPx: number
  heightPx: number
  widthMm: number
  heightMm: number
  placement: { topPct: number; leftPct: number; widthPct: number; heightPct: number }
}

export interface PricingRules {
  /** Surcharge in AMD applied when the side carries artwork. */
  frontPrint: number
  backPrint: number
  /** Additional charge for premium print finishing. */
  premiumPrint: number
  /** Minimum effective DPI accepted for production. */
  minimumDpi: number
}

export interface ProductImage {
  url: string
  alt?: string
  /** Primary card image; exactly one image should be primary. */
  primary?: boolean
  sortOrder?: number
}

export interface SizeChartRow {
  size: string
  /** Half chest, laid flat. */
  width?: number
  length?: number
  sleeve?: number
}

export interface IProduct {
  _id: Types.ObjectId
  name: string
  nameHy: string
  slug: string
  description: string
  descriptionHy: string
  categoryId: Types.ObjectId
  type: ProductType
  /** Who the garment is cut for; drives the Women / Men / Kids navigation. */
  audience: Audience
  basePrice: number
  compareAtPrice?: number | null
  images: ProductImage[]
  /**
   * How the product's imagery should be presented.
   *
   * MOCKUP    flat garment renders, shown contained on the interface's own lit dark stage.
   * STUDIO    garments cut out onto one flat brand ground; the page must put the same
   *           colour behind them or the image reads as a hole punched through the page.
   * LIFESTYLE full photographs that carry their own background and fill the frame.
   *
   * This is presentation, not provenance: it says how to frame the image, and nothing
   * about where it came from.
   */
  mediaStyle: 'MOCKUP' | 'STUDIO' | 'LIFESTYLE'
  /**
   * Photographers behind this product's imagery.
   *
   * Recorded per product rather than per image because the credit is shown once on the
   * product page, and a credit nobody can trace back to a photographer is not a credit.
   */
  photoCredits: Array<{ photographer: string; photographerUrl: string; sourceUrl: string; source: string }>
  badges: string[]
  materials?: string
  materialsHy?: string
  care?: string
  /** Garment measurements in centimetres, filled in by the shop. */
  sizeChart: SizeChartRow[]
  customization: {
    enabled: boolean
    sides: GarmentSide[]
    dpi: number
    printAreas: Partial<Record<GarmentSide, PrintAreaSpec>>
    pricingRules: PricingRules
  }
  /** Real measurements and how it is printed; absent until the shop fills them in. */
  production?: ProductionProfile
  featured: boolean
  bestseller: boolean
  active: boolean
  sortOrder: number
  createdAt: Date
  updatedAt: Date
}

const printAreaSchema = new Schema<PrintAreaSpec>(
  {
    widthPx: { type: Number, required: true, min: 1 },
    heightPx: { type: Number, required: true, min: 1 },
    widthMm: { type: Number, required: true, min: 1 },
    heightMm: { type: Number, required: true, min: 1 },
    placement: {
      topPct: { type: Number, required: true },
      leftPct: { type: Number, required: true },
      widthPct: { type: Number, required: true },
      heightPct: { type: Number, required: true },
    },
  },
  { _id: false },
)

const imageSchema = new Schema<ProductImage>(
  {
    url: { type: String, required: true },
    alt: String,
    primary: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false },
)

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    nameHy: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    descriptionHy: { type: String, default: '' },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    type: { type: String, enum: PRODUCT_TYPES, required: true, index: true },
    audience: { type: String, enum: AUDIENCES, default: 'UNISEX', index: true },
    basePrice: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    images: { type: [imageSchema], default: [] },
    mediaStyle: { type: String, enum: ['MOCKUP', 'STUDIO', 'LIFESTYLE'], default: 'MOCKUP' },
    photoCredits: {
      type: [
        new Schema(
          {
            photographer: { type: String, required: true },
            photographerUrl: { type: String, default: '' },
            sourceUrl: { type: String, default: '' },
            source: { type: String, default: 'Pexels' },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    badges: { type: [String], default: [] },
    materials: String,
    materialsHy: String,
    care: String,
    sizeChart: {
      type: [new Schema<SizeChartRow>({ size: { type: String, required: true }, width: Number, length: Number, sleeve: Number }, { _id: false })],
      default: [],
    },
    customization: {
      enabled: { type: Boolean, default: true },
      sides: { type: [String], enum: GARMENT_SIDES, default: ['FRONT', 'BACK'] },
      dpi: { type: Number, default: 300, min: 72 },
      printAreas: { type: Map, of: printAreaSchema, default: undefined },
      pricingRules: {
        frontPrint: { type: Number, default: 2000, min: 0 },
        backPrint: { type: Number, default: 2500, min: 0 },
        premiumPrint: { type: Number, default: 1500, min: 0 },
        minimumDpi: { type: Number, default: 150, min: 72 },
      },
    },
    production: { type: Schema.Types.Mixed },
    featured: { type: Boolean, default: false, index: true },
    bestseller: { type: Boolean, default: false, index: true },
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
)

productSchema.index({ active: 1, categoryId: 1, sortOrder: 1 })
productSchema.index({ active: 1, featured: -1, createdAt: -1 })
productSchema.index({ name: 'text', nameHy: 'text', description: 'text' }, { name: 'product_search' })

export const Product = model<IProduct>('Product', productSchema, 'products')
