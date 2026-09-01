import { Schema, model, type Types } from 'mongoose'

/**
 * Font registry. A design records the exact family it used; if a family is later
 * deactivated the design still resolves its metadata rather than silently rendering in a
 * substitute face.
 */
export interface IFont {
  _id: Types.ObjectId
  family: string
  displayName: string
  /** Web font served to the editor. */
  fileUrl: string
  /** Server-side file used for PDF and vector export. Optional: without it, text can still
   *  be exported as outlines or as live text referencing the family by name. */
  serverFile?: string
  supportedLanguages: string[]
  weights: string[]
  /** Whether the licence permits embedding the face into exported production files. */
  embeddable: boolean
  category: 'display' | 'sans' | 'serif' | 'mono' | 'script'
  license: string
  isActive: boolean
  sortOrder: number
  createdAt: Date
  updatedAt: Date
}

const fontSchema = new Schema<IFont>(
  {
    family: { type: String, required: true, unique: true, trim: true },
    displayName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true },
    serverFile: String,
    supportedLanguages: { type: [String], default: ['HY', 'EN'] },
    weights: { type: [String], default: ['400', '700'] },
    embeddable: { type: Boolean, default: true },
    category: { type: String, enum: ['display', 'sans', 'serif', 'mono', 'script'], default: 'sans' },
    license: { type: String, default: 'SIL Open Font License 1.1' },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
)

fontSchema.index({ isActive: 1, sortOrder: 1 })

export const Font = model<IFont>('Font', fontSchema, 'fonts')
