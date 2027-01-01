export const USER_ROLES = ['CUSTOMER', 'MANAGER', 'ADMIN'] as const
export type UserRole = (typeof USER_ROLES)[number]

/** Staff roles - anything that may reach the admin API surface. */
export const STAFF_ROLES: UserRole[] = ['MANAGER', 'ADMIN']

export const PRODUCT_TYPES = [
  'T_SHIRT',
  'OVERSIZED',
  'HOODIE',
  'SWEATSHIRT',
  // Outerwear and knitwear, photographed rather than generated. No print area is
  // calibrated against these photographs, so customization stays off for them.
  'JACKET',
  'COAT',
  'KNITWEAR',
  'ACCESSORY',
] as const
export type ProductType = (typeof PRODUCT_TYPES)[number]

export const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'IN_PRODUCTION',
  'PRINTING',
  'QUALITY_CHECK',
  'READY',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** Allowed status transitions. Every transition is recorded in orderStatusHistory. */
export const ORDER_STATUS_FLOW: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['IN_PRODUCTION', 'CANCELLED'],
  IN_PRODUCTION: ['PRINTING', 'CANCELLED'],
  PRINTING: ['QUALITY_CHECK', 'CANCELLED'],
  QUALITY_CHECK: ['READY', 'PRINTING', 'CANCELLED'],
  READY: ['SHIPPED', 'CANCELLED'],
  // Cancelled after sending: the customer refused the parcel or was not found.
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
}

export const PAYMENT_STATUSES = ['PENDING', 'AUTHORIZED', 'PAID', 'FAILED', 'REFUNDED', 'CANCELLED'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const PAYMENT_PROVIDERS = ['IDRAM', 'TELCELL', 'ARCA', 'CASH'] as const
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number]

export const DELIVERY_METHODS = ['YEREVAN', 'REGIONS', 'PICKUP'] as const
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number]

export const DESIGN_STATUSES = ['DRAFT', 'SAVED', 'ORDERED', 'ARCHIVED'] as const
export type DesignStatus = (typeof DESIGN_STATUSES)[number]

export const EXPORT_FORMATS = ['PNG', 'JPG', 'WEBP', 'SVG', 'PDF', 'AI'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const EXPORT_STATUSES = ['QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED'] as const
export type ExportStatus = (typeof EXPORT_STATUSES)[number]

export const PRODUCTION_STAGES = ['NEW', 'CONFIRMED', 'PRINTING', 'QUALITY_CHECK', 'READY', 'SHIPPED'] as const
export type ProductionStage = (typeof PRODUCTION_STAGES)[number]

export const INVENTORY_REASONS = ['RESERVE', 'RELEASE', 'DEDUCT', 'RESTOCK', 'ADJUSTMENT', 'INITIAL'] as const
export type InventoryReason = (typeof INVENTORY_REASONS)[number]

export const ASSET_KINDS = ['RASTER', 'VECTOR'] as const
export type AssetKind = (typeof ASSET_KINDS)[number]

export const AUDIENCES = ['WOMEN', 'MEN', 'KIDS', 'UNISEX'] as const
export type Audience = (typeof AUDIENCES)[number]

export const GARMENT_SIDES = ['FRONT', 'BACK'] as const
export type GarmentSide = (typeof GARMENT_SIDES)[number]

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const
export type Size = (typeof SIZES)[number]
