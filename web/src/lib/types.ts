/** Shared API response shapes. Mirrors what the server actually returns. */

export type GarmentSide = 'FRONT' | 'BACK'
export type Size = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL'
export type UserRole = 'CUSTOMER' | 'MANAGER' | 'ADMIN'

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'IN_PRODUCTION'
  | 'PRINTING'
  | 'QUALITY_CHECK'
  | 'READY'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'

export type ProductionStage = 'NEW' | 'CONFIRMED' | 'PRINTING' | 'QUALITY_CHECK' | 'READY' | 'SHIPPED'
export type PaymentProviderName = 'IDRAM' | 'TELCELL' | 'ARCA' | 'CASH'
export type DeliveryMethod = 'YEREVAN' | 'REGIONS' | 'PICKUP'

export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  phone?: string
  role: UserRole
  isActive: boolean
  preferences: { theme: 'system' | 'light' | 'dark'; language: 'hy' | 'en' }
  createdAt: string
}

export interface PrintAreaSpec {
  widthPx: number
  heightPx: number
  widthMm: number
  heightMm: number
  placement: { topPct: number; leftPct: number; widthPct: number; heightPct: number }
}

export interface SizeOption {
  variantId: string
  size: Size
  price: number
  sku: string
  available: number
  inStock: boolean
}

export interface ColorGroup {
  color: string
  colorHy: string
  colorHex: string
  sizes: SizeOption[]
  mockups: Partial<Record<GarmentSide | 'SLEEVE', string>>
  /** Per-colourway print placement on its own photographs; falls back to the product's. */
  placements?: Partial<Record<GarmentSide, PrintAreaSpec['placement']>>
  images: string[]
  fromPrice: number
}

/** Garment measurements in centimetres. */
export interface SizeChartRow {
  size: string
  width?: number
  length?: number
  sleeve?: number
}

export interface Product {
  id: string
  name: string
  nameHy: string
  slug: string
  description: string
  descriptionHy: string
  categoryId: string
  audience?: 'WOMEN' | 'MEN' | 'KIDS' | 'UNISEX'
  type: 'T_SHIRT' | 'OVERSIZED' | 'HOODIE' | 'SWEATSHIRT' | 'JACKET' | 'COAT' | 'KNITWEAR' | 'ACCESSORY'
  basePrice: number
  compareAtPrice?: number
  images: Array<{ url: string; alt?: string; primary?: boolean }>
  /** MOCKUP images sit on the dark ground; PHOTO images need a light panel behind them. */
  mediaStyle: 'MOCKUP' | 'STUDIO' | 'LIFESTYLE'
  photoCredits: Array<{ photographer: string; photographerUrl: string; sourceUrl: string; source: string }>
  badges: string[]
  materials?: string
  materialsHy?: string
  care?: string
  sizeChart?: SizeChartRow[]
  customization: {
    enabled: boolean
    sides: GarmentSide[]
    dpi: number
    printAreas: Partial<Record<GarmentSide, PrintAreaSpec>>
    pricingRules?: { frontPrint: number; backPrint: number; premiumPrint: number; minimumDpi: number }
    sidePanels?: boolean
  }
  featured: boolean
  bestseller: boolean
  colors: ColorGroup[]
}

export interface Category {
  id: string
  name: string
  nameHy: string
  slug: string
  description?: string
  descriptionHy?: string
  image?: string
  productCount: number
}

export interface Facets {
  colors: Array<{ color: string; colorHy: string; colorHex: string; count: number }>
  sizes: Size[]
  types: Array<{ type: string; count: number }>
  audiences: Array<NonNullable<Product['audience']>>
  printableDiffers: boolean
  price: { min: number; max: number }
}

export interface Paged<T> {
  items: T[]
  page: number
  limit: number
  total: number
  totalPages: number
  hasMore: boolean
}

export interface FontEntry {
  id: string
  family: string
  displayName: string
  fileUrl: string
  supportedLanguages: string[]
  weights: string[]
  embeddable: boolean
  category: 'display' | 'sans' | 'serif' | 'mono' | 'script'
}

export interface ValidationIssue {
  severity: 'ERROR' | 'WARNING'
  code: string
  message: string
  messageHy: string
  side?: GarmentSide
  objectId?: string
}

export interface DesignValidation {
  valid: boolean
  issues: ValidationIssue[]
}

export interface PriceBreakdownLine {
  key: string
  label: string
  labelHy: string
  amount: number
}

export interface CartLine {
  itemId: string
  productId: string
  variantId: string
  designId?: string
  name: string
  nameHy: string
  slug: string
  image?: string
  color: string
  colorHy: string
  colorHex: string
  size: Size
  sku: string
  quantity: number
  unitGarmentPrice: number
  unitPrintPrice: number
  unitPrice: number
  lineTotal: number
  breakdown: PriceBreakdownLine[]
  printConfiguration: { front: boolean; back: boolean }
  premiumPrint: boolean
  designPreview?: { front?: string; back?: string }
  available: number
  issues: Array<{ code: string; message: string; messageHy: string }>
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

export interface CartResponse {
  items: CartLine[]
  totals: CartTotals
  itemCount: number
  valid: boolean
}

export interface DeliveryOption {
  method: DeliveryMethod
  label: string
  labelHy: string
  price: number
  freeAbove: number
  estimatedDays: string
  estimatedDaysHy: string
}

export interface PaymentMethodOption {
  provider: PaymentProviderName
  label: string
  labelHy: string
  offline: boolean
  available: boolean
}

export interface OrderSummary {
  id: string
  orderNumber: string
  status: OrderStatus
  paymentProvider: PaymentProviderName
  paymentStatus: string
  totals: CartTotals
  itemCount: number
  hasCustomItems: boolean
  trackingToken: string
  createdAt: string
  items?: Array<{ name: string; image?: string; quantity: number; lineTotal?: number }>
}

export interface TrackingStep {
  status: OrderStatus
  label: string
  labelHy: string
  reached: boolean
  current: boolean
  at?: string
}

export interface DesignSummary {
  id: string
  productId: string
  variantId: string
  name: string
  status: 'DRAFT' | 'SAVED' | 'ORDERED' | 'ARCHIVED'
  preview: { front?: string; back?: string }
  printConfiguration: { front: boolean; back: boolean }
  updatedAt: string
  createdAt: string
  objectCount?: number
  product?: { id: string; name: string; nameHy: string; slug: string } | null
}

export interface ExportJobView {
  itemId?: string
  id: string
  side: GarmentSide
  requestedFormat: 'PNG' | 'SVG' | 'PDF' | 'AI'
  actualFormat?: 'PNG' | 'SVG' | 'PDF' | 'AI'
  formatNotice?: string
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
  fileSize?: number
  widthPx?: number
  heightPx?: number
  widthMm?: number
  heightMm?: number
  dpi: number
  validation?: { passed: boolean; checks: Array<{ id: string; label: string; passed: boolean; detail?: string }> }
  error?: string
  attempts: number
  completedAt?: string
}

export interface QuantityTier {
  minQuantity: number
  discountPercent: number
}
