import type { Category } from './types'

/** Studio photographs for the shop's own garments, where a category has no picture of its own. */
const OWN: Record<string, string> = {
  hoodies: '/uploads/photos/base-hoodie-mocha-front.jpg',
  't-shirts': '/uploads/photos/base-tee-white-front.jpg',
  oversized: '/uploads/photos/base-oversized-rose-front.jpg',
  sweatshirts: '/uploads/catalogue/ridge-hooded-puffer.jpg',
}

export const categoryPhoto = (category: Category): string | undefined => category.image || OWN[category.slug]
