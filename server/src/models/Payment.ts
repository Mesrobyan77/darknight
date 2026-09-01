import { Schema, model, type Types } from 'mongoose'
import { PAYMENT_PROVIDERS, PAYMENT_STATUSES, type PaymentProvider, type PaymentStatus } from '../types/enums.js'

export interface IPayment {
  _id: Types.ObjectId
  orderId: Types.ObjectId
  provider: PaymentProvider
  status: PaymentStatus
  amount: number
  currency: 'AMD'
  /** Identifier issued by the payment provider. */
  providerRef?: string
  /** Redirect target handed to the customer, when the provider uses a hosted page. */
  redirectUrl?: string
  /** Raw provider callback payloads, retained for reconciliation and dispute handling. */
  events: Array<{ at: Date; type: string; payload: unknown }>
  /** True when this payment was completed through a development adapter rather than a
   *  live provider. Never presented to a customer as a real settled payment. */
  simulated: boolean
  failureReason?: string
  paidAt?: Date
  createdAt: Date
  updatedAt: Date
}

const paymentSchema = new Schema<IPayment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    provider: { type: String, enum: PAYMENT_PROVIDERS, required: true },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['AMD'], default: 'AMD' },
    providerRef: { type: String, index: true },
    redirectUrl: String,
    events: {
      type: [
        new Schema(
          { at: { type: Date, default: () => new Date() }, type: String, payload: Schema.Types.Mixed },
          { _id: false },
        ),
      ],
      default: [],
    },
    simulated: { type: Boolean, default: false },
    failureReason: String,
    paidAt: Date,
  },
  { timestamps: true, minimize: false },
)

export const Payment = model<IPayment>('Payment', paymentSchema, 'payments')
