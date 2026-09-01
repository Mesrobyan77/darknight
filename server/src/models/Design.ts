import { Schema, model, type Types } from 'mongoose'
import { DESIGN_STATUSES, type DesignStatus } from '../types/enums.js'
import type { DesignObject } from '../types/design.js'

/**
 * The structured design document. This is the SOURCE OF TRUTH.
 *
 * Previews are disposable raster renderings used for UI. Production files are rebuilt from
 * `canvas` on demand, which is what keeps vector artwork, live text and font choices intact
 * all the way to Illustrator-compatible output.
 */
export interface IDesignSideCanvas {
  width: number
  height: number
  objects: DesignObject[]
}

export interface IDesign {
  _id: Types.ObjectId
  userId?: Types.ObjectId
  /** Anonymous session owner, so a guest can design before signing up. */
  guestToken?: string
  productId: Types.ObjectId
  variantId: Types.ObjectId
  name: string
  status: DesignStatus
  canvas: {
    unit: 'PX'
    dpi: number
    front: IDesignSideCanvas
    back: IDesignSideCanvas
  }
  /** Every asset referenced by any object, for integrity checks and export prefetching. */
  assets: Types.ObjectId[]
  /** Font families used, so exports can verify availability before rendering. */
  fonts: string[]
  preview: { front?: string; back?: string }
  printConfiguration: { front: boolean; back: boolean }
  createdAt: Date
  updatedAt: Date
}

const sideSchema = new Schema(
  {
    width: { type: Number, required: true, min: 1 },
    height: { type: Number, required: true, min: 1 },
    // Objects are validated by a Zod schema in the design module before they are written.
    // Mongoose stores them as-is so no design detail is lost to a partial schema.
    objects: { type: [Schema.Types.Mixed], default: [] },
  },
  { _id: false },
)

const designSchema = new Schema<IDesign>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestToken: { type: String, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: DESIGN_STATUSES, default: 'DRAFT', index: true },
    canvas: {
      unit: { type: String, enum: ['PX'], default: 'PX' },
      dpi: { type: Number, default: 300, min: 72 },
      front: { type: sideSchema, required: true },
      back: { type: sideSchema, required: true },
    },
    assets: [{ type: Schema.Types.ObjectId, ref: 'DesignAsset' }],
    fonts: { type: [String], default: [] },
    preview: { front: String, back: String },
    printConfiguration: {
      front: { type: Boolean, default: true },
      back: { type: Boolean, default: false },
    },
  },
  { timestamps: true, minimize: false },
)

designSchema.index({ userId: 1, status: 1, updatedAt: -1 })

export const Design = model<IDesign>('Design', designSchema, 'designs')

/**
 * A user's design library entry. Kept separate from `designs` so that ordering a design,
 * or an admin inspecting one, never mutates the customer's saved library.
 */
export interface ISavedDesign {
  _id: Types.ObjectId
  userId: Types.ObjectId
  designId: Types.ObjectId
  name: string
  pinned: boolean
  lastOpenedAt?: Date
  createdAt: Date
  updatedAt: Date
}

const savedDesignSchema = new Schema<ISavedDesign>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    designId: { type: Schema.Types.ObjectId, ref: 'Design', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    pinned: { type: Boolean, default: false },
    lastOpenedAt: Date,
  },
  { timestamps: true },
)

savedDesignSchema.index({ userId: 1, designId: 1 }, { unique: true })
savedDesignSchema.index({ userId: 1, pinned: -1, updatedAt: -1 })

export const SavedDesign = model<ISavedDesign>('SavedDesign', savedDesignSchema, 'savedDesigns')
