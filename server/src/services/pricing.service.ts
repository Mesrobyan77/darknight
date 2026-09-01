import type { IProduct } from '../models/Product.js'
import type { IProductVariant } from '../models/ProductVariant.js'
import type { PrintPricingSettings, DeliverySettings } from '../models/Setting.js'
import type { DeliveryMethod } from '../types/enums.js'
import { getDeliverySettings, getPrintPricing } from '../modules/settings/settings.service.js'
import { badRequest } from '../lib/errors.js'

export interface PriceLineInput {
  product: Pick<IProduct, 'basePrice' | 'customization'>
  variant: Pick<IProductVariant, 'price' | 'priceModifier'>
  printConfiguration: { front: boolean; back: boolean }
  premiumPrint: boolean
  quantity: number
}

export interface PriceLineResult {
  unitGarmentPrice: number
  unitPrintPrice: number
  unitPrice: number
  lineTotal: number
  /** Itemised breakdown, mirrored in the UI so the customer sees what they are paying for. */
  breakdown: Array<{ key: string; label: string; labelHy: string; amount: number }>
}

/**
 * Computes the price of one cart line.
 *
 * This runs on the server for both the live UI quote and the final order. The frontend
 * calls it for display only; whatever it shows is recomputed here before money is taken.
 */
export function priceLine(input: PriceLineInput, pricing: PrintPricingSettings): PriceLineResult {
  const { product, variant, printConfiguration, premiumPrint, quantity } = input

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
    throw badRequest('Quantity must be a whole number between 1 and 999.')
  }

  const unitGarmentPrice = Math.max(0, Math.round(variant.price + (variant.priceModifier ?? 0)))

  const rules = product.customization?.pricingRules
  const frontPrice = rules?.frontPrint ?? pricing.frontPrint
  const backPrice = rules?.backPrint ?? pricing.backPrint
  const premiumPrice = rules?.premiumPrint ?? pricing.premiumPrint

  const breakdown: PriceLineResult['breakdown'] = [
    { key: 'garment', label: 'Base garment', labelHy: 'Հագուստ', amount: unitGarmentPrice },
  ]

  let unitPrintPrice = 0
  if (printConfiguration.front) {
    unitPrintPrice += frontPrice
    breakdown.push({ key: 'front', label: 'Front print', labelHy: 'Դիմային տպագրություն', amount: frontPrice })
  }
  if (printConfiguration.back) {
    unitPrintPrice += backPrice
    breakdown.push({ key: 'back', label: 'Back print', labelHy: 'Հետևի տպագրություն', amount: backPrice })
  }
  if (premiumPrint && (printConfiguration.front || printConfiguration.back)) {
    unitPrintPrice += premiumPrice
    breakdown.push({ key: 'premium', label: 'Premium print', labelHy: 'Պրեմիում տպագրություն', amount: premiumPrice })
  }

  const unitPrice = unitGarmentPrice + unitPrintPrice
  return { unitGarmentPrice, unitPrintPrice, unitPrice, lineTotal: unitPrice * quantity, breakdown }
}

/** Percentage discount earned by the total number of units in the cart. */
export function quantityDiscountPercent(totalUnits: number, pricing: PrintPricingSettings): number {
  const tiers = [...(pricing.quantityTiers ?? [])].sort((a, b) => b.minQuantity - a.minQuantity)
  return tiers.find((t) => totalUnits >= t.minQuantity)?.discountPercent ?? 0
}

export interface CartTotals {
  subtotal: number
  printTotal: number
  discount: number
  discountPercent: number
  delivery: number
  total: number
  currency: 'AMD'
  totalUnits: number
}

export function computeTotals(
  lines: Array<{ unitGarmentPrice: number; unitPrintPrice: number; quantity: number }>,
  deliveryPrice: number,
  pricing: PrintPricingSettings,
): CartTotals {
  const subtotal = lines.reduce((sum, l) => sum + l.unitGarmentPrice * l.quantity, 0)
  const printTotal = lines.reduce((sum, l) => sum + l.unitPrintPrice * l.quantity, 0)
  const totalUnits = lines.reduce((sum, l) => sum + l.quantity, 0)

  const discountPercent = quantityDiscountPercent(totalUnits, pricing)
  const discount = Math.round(((subtotal + printTotal) * discountPercent) / 100)
  const total = Math.max(0, subtotal + printTotal - discount + deliveryPrice)

  return { subtotal, printTotal, discount, discountPercent, delivery: deliveryPrice, total, currency: 'AMD', totalUnits }
}

/** Resolves the delivery charge from settings, honouring the free-delivery threshold. */
export async function resolveDeliveryPrice(
  method: DeliveryMethod,
  merchandiseTotal: number,
): Promise<{ price: number; config: DeliverySettings['methods'][number] }> {
  const settings = await getDeliverySettings()
  const config = settings.methods.find((m) => m.method === method && m.active)
  if (!config) throw badRequest('This delivery method is not available.')
  const price = config.freeAbove > 0 && merchandiseTotal >= config.freeAbove ? 0 : config.price
  return { price, config }
}

export { getPrintPricing }
