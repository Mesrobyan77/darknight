import type { Category } from './types'

/** Pictures for the kinds of clothes the shop starts with, where a category has none of its own. */
const OWN: Record<string, string> = {
  't-shirts': '/photos/kind-tees.webp',
  oversized: '/photos/kind-oversized.webp',
  hoodies: '/photos/kind-hoodies.webp',
  sweatshirts: '/photos/kind-sweatshirts.webp',
  parkas: '/photos/kind-jackets.webp',
  jackets: '/photos/rail.webp',
  coats: '/photos/cotton.webp',
  knitwear: '/photos/kind-knitwear.webp',
}

export const categoryPhoto = (category: Category): string | undefined => category.image || OWN[category.slug]
