import { Schema, model, type Types } from 'mongoose'

/**
 * Cart items never store money. Prices are recomputed server-side on every read and again
 * at checkout, so a stale or tampered client value can never influence what is charged.
 *
 * Each customised item points at its OWN design document; two customised lines never share
 * mutable design state.
 */
export interface ICartItem {
  _id: Types.ObjectId
  productId: Types.ObjectId
  variantId: Types.ObjectId
  designId?: Types.ObjectId
  quantity: number
  printConfiguration: { front: boolean; back: boolean }
  premiumPrint: boolean
  addedAt: Date
}

export interface ICart {
  _id: Types.ObjectId
  userId?: Types.ObjectId
  guestToken?: string
  items: ICartItem[]
  createdAt: Date
  updatedAt: Date
}

const cartItemSchema = new Schema<ICartItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant', required: true },
    designId: { type: Schema.Types.ObjectId, ref: 'Design' },
    quantity: { type: Number, required: true, min: 1, max: 999, default: 1 },
    printConfiguration: {
      front: { type: Boolean, default: false },
      back: { type: Boolean, default: false },
    },
    premiumPrint: { type: Boolean, default: false },
    addedAt: { type: Date, default: () => new Date() },
  },
  { _id: true },
)

const cartSchema = new Schema<ICart>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestToken: { type: String, index: true },
    items: { type: [cartItemSchema], default: [] },
  },
  { timestamps: true },
)

/** Abandoned guest carts expire after 30 days. */
cartSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30, partialFilterExpression: { userId: null } })

export const Cart = model<ICart>('Cart', cartSchema, 'carts')
