import { Schema, model, type Types } from 'mongoose'
import { DELIVERY_METHODS, type DeliveryMethod } from '../types/enums.js'

export interface IShipment {
  _id: Types.ObjectId
  orderId: Types.ObjectId
  method: DeliveryMethod
  carrier?: string
  trackingNumber?: string
  addressLine: string
  recipientName: string
  recipientPhone: string
  cost: number
  status: 'PREPARING' | 'DISPATCHED' | 'DELIVERED' | 'RETURNED'
  dispatchedAt?: Date
  deliveredAt?: Date
  createdAt: Date
  updatedAt: Date
}

const shipmentSchema = new Schema<IShipment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    method: { type: String, enum: DELIVERY_METHODS, required: true },
    carrier: String,
    trackingNumber: { type: String, index: true },
    addressLine: { type: String, required: true },
    recipientName: { type: String, required: true },
    recipientPhone: { type: String, required: true },
    cost: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['PREPARING', 'DISPATCHED', 'DELIVERED', 'RETURNED'],
      default: 'PREPARING',
      index: true,
    },
    dispatchedAt: Date,
    deliveredAt: Date,
  },
  { timestamps: true },
)

export const Shipment = model<IShipment>('Shipment', shipmentSchema, 'shipments')
