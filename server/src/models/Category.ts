import { Schema, model, type Types } from 'mongoose'

export interface ICategory {
  _id: Types.ObjectId
  name: string
  nameHy: string
  slug: string
  description?: string
  descriptionHy?: string
  image?: string
  parentId?: Types.ObjectId | null
  sortOrder: number
  active: boolean
  createdAt: Date
  updatedAt: Date
}

const categorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    nameHy: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: String,
    descriptionHy: String,
    image: String,
    parentId: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
)

categorySchema.index({ active: 1, sortOrder: 1 })

export const Category = model<ICategory>('Category', categorySchema, 'categories')
