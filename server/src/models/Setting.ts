import { Schema, model, type Types } from 'mongoose'

/**
 * Key/value application configuration. Delivery pricing, print pricing, tax and payment
 * toggles all live here so nothing operational is hardcoded into React components.
 */
export interface ISetting {
  _id: Types.ObjectId
  key: string
  value: unknown
  description?: string
  updatedBy?: Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

const settingSchema = new Schema<ISetting>(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: Schema.Types.Mixed, required: true },
    description: String,
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, minimize: false },
)

export const Setting = model<ISetting>('Setting', settingSchema, 'settings')

export const SETTING_KEYS = {
  DELIVERY: 'delivery',
  PRINT_PRICING: 'printPricing',
  PAYMENTS: 'payments',
  STORE: 'store',
  PRODUCTION: 'production',
} as const

export interface DeliverySettings {
  methods: Array<{
    method: 'YEREVAN' | 'REGIONS' | 'PICKUP'
    label: string
    labelHy: string
    price: number
    /** Order subtotal above which delivery becomes free. 0 disables the threshold. */
    freeAbove: number
    estimatedDays: string
    estimatedDaysHy: string
    active: boolean
  }>
}

export interface PrintPricingSettings {
  /** Fallback surcharges used when a product does not define its own pricing rules. */
  frontPrint: number
  backPrint: number
  premiumPrint: number
  /** Percentage discount applied per quantity tier. */
  quantityTiers: Array<{ minQuantity: number; discountPercent: number }>
}

export interface PaymentSettings {
  providers: Array<{
    provider: 'IDRAM' | 'TELCELL' | 'ARCA' | 'CASH'
    label: string
    labelHy: string
    active: boolean
    /** True once real credentials are configured for this provider. */
    configured: boolean
  }>
}
