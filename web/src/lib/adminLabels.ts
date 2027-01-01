/** The shop's own codes in the words of the person who runs it. */
type Words = Record<string, { en: string; hy: string }>

const pick = (words: Words) => (code: string, isHy: boolean) => (words[code] ? words[code][isHy ? 'hy' : 'en'] : code.replace(/_/g, ' '))

export const stageLabel = pick({
  NEW: { en: 'New', hy: 'Նոր' },
  CONFIRMED: { en: 'Confirmed', hy: 'Հաստատված' },
  PRINTING: { en: 'Printing', hy: 'Տպագրվում է' },
  QUALITY_CHECK: { en: 'Quality check', hy: 'Որակի ստուգում' },
  READY: { en: 'Ready', hy: 'Պատրաստ' },
  SHIPPED: { en: 'Shipped', hy: 'Ուղարկված' },
})

const provider = pick({
  CASH: { en: 'Cash', hy: 'Կանխիկ' },
  IDRAM: { en: 'Idram', hy: 'Idram' },
  TELCELL: { en: 'Telcell', hy: 'Telcell' },
  ARCA: { en: 'Card', hy: 'Քարտ' },
})

const payment = pick({
  PENDING: { en: 'not paid yet', hy: 'դեռ չի վճարվել' },
  AUTHORIZED: { en: 'held', hy: 'պահված է' },
  PAID: { en: 'paid', hy: 'վճարված' },
  FAILED: { en: 'failed', hy: 'չստացվեց' },
  REFUNDED: { en: 'refunded', hy: 'վերադարձված' },
  CANCELLED: { en: 'cancelled', hy: 'չեղարկված' },
})

export const paymentLabel = (order: { paymentProvider: string; paymentStatus: string; status?: string }, isHy: boolean) =>
  provider(order.paymentProvider, isHy) + ' · ' +
  // "Not paid yet" under a cancelled order reads as if money were still owed.
  (order.status === 'CANCELLED' && order.paymentStatus === 'PENDING' ? (isHy ? 'չի վճարվել' : 'not paid') : payment(order.paymentStatus, isHy))

/** Parts of a garment; the sleeves are the wearer's. */
export const regionLabel = pick({
  FRONT: { en: 'Front', hy: 'Դիմաց' },
  BACK: { en: 'Back', hy: 'Հետև' },
  LEFT_SLEEVE: { en: 'Left sleeve', hy: 'Ձախ թև' },
  RIGHT_SLEEVE: { en: 'Right sleeve', hy: 'Աջ թև' },
  LEFT_SIDE: { en: 'Left side', hy: 'Ձախ կողք' },
  RIGHT_SIDE: { en: 'Right side', hy: 'Աջ կողք' },
  HOOD: { en: 'Hood', hy: 'Գլխարկ' },
})

export const roleLabel = pick({
  ADMIN: { en: 'Admin', hy: 'Ադմին' },
  MANAGER: { en: 'Manager', hy: 'Մենեջեր' },
  CUSTOMER: { en: 'Customer', hy: 'Հաճախորդ' },
})

export const permissionLabel = pick({
  'orders:read': { en: 'Sees orders', hy: 'Տեսնում է պատվերները' },
  'orders:write': { en: 'Changes orders', hy: 'Փոխում է պատվերները' },
  'products:read': { en: 'Sees products', hy: 'Տեսնում է ապրանքները' },
  'products:write': { en: 'Changes products', hy: 'Փոխում է ապրանքները' },
  'inventory:read': { en: 'Sees stock', hy: 'Տեսնում է պահեստը' },
  'inventory:write': { en: 'Changes stock', hy: 'Փոխում է պահեստը' },
  'designs:read': { en: 'Sees designs', hy: 'Տեսնում է դիզայնները' },
  'production:read': { en: 'Sees production', hy: 'Տեսնում է արտադրությունը' },
  'production:write': { en: 'Changes production', hy: 'Փոխում է արտադրությունը' },
  'customers:read': { en: 'Sees customers', hy: 'Տեսնում է հաճախորդներին' },
  'analytics:read': { en: 'Sees figures', hy: 'Տեսնում է թվերը' },
  'settings:write': { en: 'Changes settings', hy: 'Փոխում է կարգավորումները' },
  'users:write': { en: 'Manages staff', hy: 'Կառավարում է աշխատակիցներին' },
})

export const deliveryLabel = pick({
  YEREVAN: { en: 'Delivery in Yerevan', hy: 'Առաքում Երևանում' },
  REGIONS: { en: 'Delivery to the regions', hy: 'Առաքում մարզեր' },
  PICKUP: { en: 'Pickup', hy: 'Կվերցնի ինքը' },
})

export const designStatusLabel = pick({
  DRAFT: { en: 'Draft', hy: 'Սևագիր' },
  SAVED: { en: 'Saved', hy: 'Պահպանված' },
  ORDERED: { en: 'Ordered', hy: 'Պատվիրված' },
  ARCHIVED: { en: 'Archived', hy: 'Արխիվում' },
})

const MONTHS_HY = ['հնվ', 'փտվ', 'մրտ', 'ապր', 'մյս', 'հնս', 'հլս', 'օգս', 'սեպ', 'հոկ', 'նոյ', 'դեկ']

export const monthLabel = (point: { label: string; month: number }, isHy: boolean) => (isHy ? (MONTHS_HY[point.month - 1] ?? point.label) : point.label)
