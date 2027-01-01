import { Schema, model, type Types } from 'mongoose'
import {
  DELIVERY_METHODS,
  ORDER_STATUSES,
  PAYMENT_PROVIDERS,
  PAYMENT_STATUSES,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentProvider,
  type PaymentStatus,
} from '../types/enums.js'

export interface OrderCustomer {
  firstName: string
  lastName: string
  phone: string
  email?: string
}

export interface OrderDelivery {
  method: DeliveryMethod
  region?: string
  city?: string
  district?: string
  street?: string
  building?: string
  apartment?: string
  instructions?: string
  price: number
}

export interface OrderTotals {
  /** Garment subtotal before print surcharges. */
  subtotal: number
  printTotal: number
  discount: number
  delivery: number
  total: number
  currency: 'AMD'
}

export interface IOrder {
  _id: Types.ObjectId
  orderNumber: string
  userId?: Types.ObjectId
  customer: OrderCustomer
  delivery: OrderDelivery
  totals: OrderTotals
  status: OrderStatus
  paymentProvider: PaymentProvider
  paymentStatus: PaymentStatus
  /** Opaque token for the public tracking page; never an ObjectId. */
  trackingToken: string
  itemCount: number
  /** True when any line carries a custom design, so production can filter quickly. */
  hasCustomItems: boolean
  customerNote?: string
  internalNote?: string
  confirmedAt?: Date
  shippedAt?: Date
  deliveredAt?: Date
  cancelledAt?: Date
  cancellationReason?: string
  /** When somebody of the shop said the cash is in hand, and who. */
  cashReceivedAt?: Date
  cashReceivedBy?: string
  createdAt: Date
  updatedAt: Date
}

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, uppercase: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    customer: {
      firstName: { type: String, required: true, trim: true, maxlength: 80 },
      lastName: { type: String, required: true, trim: true, maxlength: 80 },
      phone: { type: String, required: true, trim: true },
      email: { type: String, lowercase: true, trim: true },
    },
    delivery: {
      method: { type: String, enum: DELIVERY_METHODS, required: true },
      region: String,
      city: String,
      district: String,
      street: String,
      building: String,
      apartment: String,
      instructions: { type: String, maxlength: 500 },
      price: { type: Number, required: true, min: 0 },
    },
    totals: {
      subtotal: { type: Number, required: true, min: 0 },
      printTotal: { type: Number, required: true, min: 0, default: 0 },
      discount: { type: Number, required: true, min: 0, default: 0 },
      delivery: { type: Number, required: true, min: 0, default: 0 },
      total: { type: Number, required: true, min: 0 },
      currency: { type: String, enum: ['AMD'], default: 'AMD' },
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'PENDING', index: true },
    paymentProvider: { type: String, enum: PAYMENT_PROVIDERS, required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', index: true },
    trackingToken: { type: String, required: true, unique: true },
    itemCount: { type: Number, required: true, min: 1 },
    hasCustomItems: { type: Boolean, default: false, index: true },
    customerNote: { type: String, maxlength: 1000 },
    internalNote: { type: String, maxlength: 2000 },
    confirmedAt: Date,
    shippedAt: Date,
    deliveredAt: Date,
    cancelledAt: Date,
    cancellationReason: String,
    cashReceivedAt: Date,
    cashReceivedBy: String,
  },
  { timestamps: true },
)

orderSchema.index({ createdAt: -1 })
orderSchema.index({ status: 1, createdAt: -1 })
orderSchema.index({ 'customer.phone': 1 })
orderSchema.index({ 'customer.email': 1 })

export const Order = model<IOrder>('Order', orderSchema, 'orders')
