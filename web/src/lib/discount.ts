import type { QuantityTier } from './types'

/** What the cart will take off this many pieces: the shop's own tiers, rounded as the server rounds. */
export function quantityDiscount(tiers: QuantityTier[] | undefined, pieces: number, amount: number) {
  const percent =
    [...(tiers ?? [])].sort((a, b) => b.minQuantity - a.minQuantity).find((tier) => pieces >= tier.minQuantity)?.discountPercent ?? 0
  return { percent, discount: Math.round((amount * percent) / 100) }
}
