import { Schema, model, type Types } from 'mongoose'
import { ASSET_KINDS, type AssetKind } from '../types/enums.js'

/**
 * Metadata for one uploaded artwork file. The binary lives in object storage; MongoDB
 * holds only metadata plus, for vectors, the sanitized SVG markup so exports can rebuild
 * true vector output without a second round trip.
 */
export interface IDesignAsset {
  _id: Types.ObjectId
  ownerId?: Types.ObjectId
  /** Who uploaded it before signing in. */
  guestToken?: string
  filename: string
  storageKey: string
  /** The file exactly as the customer sent it, when the working copy had to be changed. */
  originalKey?: string
  thumbnailKey?: string
  previewKey?: string
  mime: string
  kind: AssetKind
  size: number
  width: number
  height: number
  /** DPI reported by the source file, when present. Used only as a hint. */
  sourceDpi?: number
  hasTransparency: boolean
  checksum: string
  /** Sanitized SVG source for vector assets. Never rendered unsanitized. */
  svgMarkup?: string
  /** Library assets (elements, stickers) are public; customer uploads are not. */
  isPublic: boolean
  createdAt: Date
  updatedAt: Date
}

const assetSchema = new Schema<IDesignAsset>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestToken: { type: String, index: true },
    filename: { type: String, required: true, maxlength: 260 },
    storageKey: { type: String, required: true, unique: true },
    originalKey: String,
    // A picture is asked for by any of its keys, each time it is shown.
    thumbnailKey: { type: String, index: { sparse: true } },
    previewKey: { type: String, index: { sparse: true } },
    mime: { type: String, required: true },
    kind: { type: String, enum: ASSET_KINDS, required: true },
    size: { type: Number, required: true, min: 0 },
    width: { type: Number, required: true, min: 0 },
    height: { type: Number, required: true, min: 0 },
    sourceDpi: Number,
    hasTransparency: { type: Boolean, default: false },
    checksum: { type: String, required: true, index: true },
    svgMarkup: { type: String, select: false },
    isPublic: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
)

assetSchema.index({ ownerId: 1, createdAt: -1 })

export const DesignAsset = model<IDesignAsset>('DesignAsset', assetSchema, 'designAssets')
