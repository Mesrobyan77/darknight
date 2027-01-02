import { BRAND } from '../../config/brand.js'
import { Setting, SETTING_KEYS, type DeliverySettings, type PaymentSettings, type PrintPricingSettings } from '../../models/Setting.js'
import { env } from '../../config/env.js'

/**
 * Operational configuration lives in MongoDB, not in components. These defaults seed a
 * fresh database and act as the fallback if a settings row is ever missing.
 */
export const DEFAULT_DELIVERY: DeliverySettings = {
  methods: [
    {
      method: 'YEREVAN',
      label: 'Yerevan delivery',
      labelHy: 'Առաքում Երևանում',
      price: 1000,
      freeAbove: 30000,
      estimatedDays: '1-2 business days',
      estimatedDaysHy: '1-2 աշխատանքային օր',
      active: true,
    },
    {
      method: 'REGIONS',
      label: 'Regional delivery',
      labelHy: 'Առաքում մարզեր',
      price: 2000,
      freeAbove: 50000,
      estimatedDays: '2-4 business days',
      estimatedDaysHy: '2-4 աշխատանքային օր',
      active: true,
    },
    {
      method: 'PICKUP',
      label: 'Pickup in Yerevan',
      labelHy: 'Վերցնել Երևանից',
      price: 0,
      freeAbove: 0,
      estimatedDays: 'Ready in 1-3 days',
      estimatedDaysHy: 'Պատրաստ 1-3 օրում',
      active: true,
    },
  ],
}

export const DEFAULT_PRINT_PRICING: PrintPricingSettings = {
  frontPrint: 2000,
  backPrint: 2500,
  premiumPrint: 1500,
  quantityTiers: [
    { minQuantity: 3, discountPercent: 5 },
    { minQuantity: 5, discountPercent: 10 },
    { minQuantity: 10, discountPercent: 15 },
  ],
}

export const DEFAULT_PAYMENTS: PaymentSettings = {
  providers: [
    { provider: 'IDRAM', label: 'Idram', labelHy: 'Idram', active: true, configured: Boolean(env.IDRAM_MERCHANT_ID) },
    { provider: 'TELCELL', label: 'Telcell', labelHy: 'Telcell', active: true, configured: Boolean(env.TELCELL_SHOP_ID) },
    { provider: 'ARCA', label: 'Card (ArCa)', labelHy: 'Քարտով (ArCa)', active: true, configured: Boolean(env.ARCA_MERCHANT_ID) },
    { provider: 'CASH', label: 'Cash on delivery', labelHy: 'Կանխիկ առաքման պահին', active: true, configured: true },
  ],
}

export const DEFAULT_STORE = {
  name: BRAND,
  currency: 'AMD',
  supportEmail: '',
  supportPhone: '',
  instagram: '',
}

const DEFAULTS: Record<string, unknown> = {
  [SETTING_KEYS.DELIVERY]: DEFAULT_DELIVERY,
  [SETTING_KEYS.PRINT_PRICING]: DEFAULT_PRINT_PRICING,
  [SETTING_KEYS.PAYMENTS]: DEFAULT_PAYMENTS,
  [SETTING_KEYS.STORE]: DEFAULT_STORE,
}

const cache = new Map<string, { value: unknown; at: number }>()
/** Every change goes through `setSetting`, which forgets the old value; this is for changes made by hand. */
const TTL_MS = 5 * 60_000

export async function getSetting<T>(key: string): Promise<T> {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T

  const row = await Setting.findOne({ key }).lean()
  const value = (row?.value ?? DEFAULTS[key]) as T
  cache.set(key, { value, at: Date.now() })
  return value
}

export async function setSetting(key: string, value: unknown, updatedBy?: string): Promise<void> {
  await Setting.findOneAndUpdate(
    { key },
    { $set: { value, updatedBy } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )
  cache.delete(key)
}

export function invalidateSettingsCache(): void {
  cache.clear()
}

export const getDeliverySettings = () => getSetting<DeliverySettings>(SETTING_KEYS.DELIVERY)
export const getPrintPricing = () => getSetting<PrintPricingSettings>(SETTING_KEYS.PRINT_PRICING)
export const getPaymentSettings = () => getSetting<PaymentSettings>(SETTING_KEYS.PAYMENTS)
