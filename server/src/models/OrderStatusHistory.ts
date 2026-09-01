import { Schema, model, type Types } from 'mongoose'
import { ORDER_STATUSES, type OrderStatus } from '../types/enums.js'

/** Immutable audit trail of every order status transition. */
export interface IOrderStatusHistory {
  _id: Types.ObjectId
  orderId: Types.ObjectId
  previousStatus?: OrderStatus
  newStatus: OrderStatus
  actorId?: Types.ObjectId
  actorLabel: string
  note?: string
  createdAt: Date
}

const historySchema = new Schema<IOrderStatusHistory>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    previousStatus: { type: String, enum: ORDER_STATUSES },
    newStatus: { type: String, enum: ORDER_STATUSES, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorLabel: { type: String, required: true, default: 'system' },
    note: { type: String, maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

historySchema.index({ orderId: 1, createdAt: 1 })

export const OrderStatusHistory = model<IOrderStatusHistory>(
  'OrderStatusHistory',
  historySchema,
  'orderStatusHistory',
)
