import { Schema, model, type Types } from 'mongoose'
import { INVENTORY_REASONS, type InventoryReason } from '../types/enums.js'

export interface IInventory {
  _id: Types.ObjectId
  variantId: Types.ObjectId
  productId: Types.ObjectId
  /** Physical units on hand, including units reserved for unfulfilled orders. */
  stock: number
  /** Units committed to orders that have not yet been deducted. */
  reserved: number
  lowStockThreshold: number
  updatedAt: Date
  createdAt: Date
}

const inventorySchema = new Schema<IInventory>(
  {
    variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant', required: true, unique: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    stock: { type: Number, required: true, default: 0, min: 0 },
    reserved: { type: Number, required: true, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
  },
  { timestamps: true },
)

/** Units a customer can actually buy right now. */
inventorySchema.virtual('available').get(function (this: IInventory) {
  return Math.max(0, this.stock - this.reserved)
})
inventorySchema.set('toJSON', { virtuals: true })
inventorySchema.set('toObject', { virtuals: true })

export const Inventory = model<IInventory>('Inventory', inventorySchema, 'inventory')

export interface IInventoryTransaction {
  _id: Types.ObjectId
  variantId: Types.ObjectId
  orderId?: Types.ObjectId
  reason: InventoryReason
  /** Signed change applied to `stock`. */
  stockDelta: number
  /** Signed change applied to `reserved`. */
  reservedDelta: number
  note?: string
  actorId?: Types.ObjectId
  createdAt: Date
}

const transactionSchema = new Schema<IInventoryTransaction>(
  {
    variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    reason: { type: String, enum: INVENTORY_REASONS, required: true },
    stockDelta: { type: Number, required: true, default: 0 },
    reservedDelta: { type: Number, required: true, default: 0 },
    note: String,
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

transactionSchema.index({ createdAt: -1 })

export const InventoryTransaction = model<IInventoryTransaction>(
  'InventoryTransaction',
  transactionSchema,
  'inventoryTransactions',
)
