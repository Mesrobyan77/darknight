import type { GarmentKind } from './garments.js'

export interface SeedColor {
  color: string
  colorHy: string
  colorHex: string
}

export const COLORS: Record<string, SeedColor> = {
  BLACK: { color: 'Black', colorHy: 'Սև', colorHex: '#0b0b0b' },
  BONE: { color: 'Bone', colorHy: 'Ոսկրագույն', colorHex: '#ece7dd' },
  CHARCOAL: { color: 'Charcoal', colorHy: 'Ածխագույն', colorHex: '#3a3a3c' },
  SLATE: { color: 'Slate', colorHy: 'Կապտամոխրագույն', colorHex: '#5b6472' },
  WHITE: { color: 'White', colorHy: 'Սպիտակ', colorHex: '#f4f4f2' },
  SAGE: { color: 'Sage', colorHy: 'Խոլորձագույն', colorHex: '#a9b8a0' },
  ROSE: { color: 'Rose', colorHy: 'Վարդագույն', colorHex: '#c9707a' },
  MOCHA: { color: 'Mocha', colorHy: 'Մոկա', colorHex: '#a98672' },
  BEIGE: { color: 'Beige', colorHy: 'Բեժ', colorHex: '#cbbfae' },
}

/**
 * Print area geometry per garment type.
 *
 * `widthPx`/`heightPx` are the production canvas at 300 DPI; the mm values are the real
 * printed size. `placement` positions that rectangle over the garment mockup as
 * percentages, so it stays correct at every rendered size on every device.
 */
export const PRINT_AREAS: Record<
  GarmentKind,
  {
    FRONT: { widthPx: number; heightPx: number; widthMm: number; heightMm: number; placement: { topPct: number; leftPct: number; widthPct: number; heightPct: number } }
    BACK: { widthPx: number; heightPx: number; widthMm: number; heightMm: number; placement: { topPct: number; leftPct: number; widthPct: number; heightPct: number } }
  }
> = {
  tee: {
    FRONT: {
      widthPx: 3000,
      heightPx: 3600,
      widthMm: 254,
      heightMm: 304.8,
      placement: { topPct: 22, leftPct: 33, widthPct: 34, heightPct: 34 },
    },
    BACK: {
      widthPx: 3000,
      heightPx: 3600,
      widthMm: 254,
      heightMm: 304.8,
      placement: { topPct: 19, leftPct: 33, widthPct: 34, heightPct: 34 },
    },
  },
  oversized: {
    FRONT: {
      widthPx: 3300,
      heightPx: 3900,
      widthMm: 279.4,
      heightMm: 330.2,
      placement: { topPct: 21, leftPct: 31.5, widthPct: 37, heightPct: 36.4 },
    },
    BACK: {
      widthPx: 3300,
      heightPx: 3900,
      widthMm: 279.4,
      heightMm: 330.2,
      placement: { topPct: 18, leftPct: 31.5, widthPct: 37, heightPct: 36.4 },
    },
  },
  hoodie: {
    FRONT: {
      widthPx: 2800,
      heightPx: 3200,
      widthMm: 237,
      heightMm: 271,
      placement: { topPct: 21, leftPct: 34, widthPct: 32, heightPct: 30.5 },
    },
    BACK: {
      widthPx: 3000,
      heightPx: 3600,
      widthMm: 254,
      heightMm: 304.8,
      placement: { topPct: 17, leftPct: 33, widthPct: 34, heightPct: 34 },
    },
  },
  sweatshirt: {
    FRONT: {
      widthPx: 3000,
      heightPx: 3600,
      widthMm: 254,
      heightMm: 304.8,
      placement: { topPct: 21, leftPct: 33, widthPct: 34, heightPct: 34 },
    },
    BACK: {
      widthPx: 3000,
      heightPx: 3600,
      widthMm: 254,
      heightMm: 304.8,
      placement: { topPct: 18, leftPct: 33, widthPct: 34, heightPct: 34 },
    },
  },
}

export interface SeedProduct {
  name: string
  nameHy: string
  slug: string
  kind: GarmentKind
  type: 'T_SHIRT' | 'OVERSIZED' | 'HOODIE' | 'SWEATSHIRT'
  category: string
  basePrice: number
  compareAtPrice?: number
  description: string
  descriptionHy: string
  materials: string
  materialsHy: string
  badges: string[]
  colors: string[]
  featured?: boolean
  bestseller?: boolean
  /** Cut for children; uses the kids studio photograph. */
  kids?: boolean
}

export const CATEGORIES = [
  { name: 'T-Shirts', nameHy: 'Շապիկներ', slug: 't-shirts', descriptionHy: 'Ծանր բամբակ, ուղիղ ուրվագիծ', description: 'Heavyweight cotton, straight silhouette', sortOrder: 1 },
  { name: 'Oversized', nameHy: 'Օվերսայզ', slug: 'oversized', descriptionHy: 'Լայն ուսագիծ, երկար կտրվածք', description: 'Dropped shoulders, longer cut', sortOrder: 2 },
  { name: 'Hoodies', nameHy: 'Հուդիներ', slug: 'hoodies', descriptionHy: 'Խիտ ֆլիս, կրկնակի կարեր', description: 'Dense fleece, double-stitched seams', sortOrder: 3 },
  { name: 'Sweatshirts', nameHy: 'Սվիտշոթներ', slug: 'sweatshirts', descriptionHy: 'Կլոր վզնոց, ամրացված կարեր', description: 'Crewneck, reinforced seams', sortOrder: 4 },
]

export const PRODUCTS: SeedProduct[] = [
  {
    name: 'ONSLAUGHT HOODIE',
    nameHy: 'ONSLAUGHT ՀՈՒԴԻ',
    slug: 'onslaught-hoodie',
    kind: 'hoodie',
    type: 'HOODIE',
    category: 'hoodies',
    basePrice: 26000,
    compareAtPrice: 31000,
    description: 'Heavyweight 420 GSM fleece with a dropped shoulder and a boxed hood. Built to carry a print without losing its shape.',
    descriptionHy: '420 գրամանոց ծանր ֆլիս՝ իջեցված ուսագծով և կառուցված գլխարկով։ Պահում է ձևը տպագրությունից հետո։',
    materials: '80% cotton / 20% polyester, 420 GSM',
    materialsHy: '80% բամբակ / 20% պոլիեսթեր, 420 գ/մ²',
    badges: ['HEAVYWEIGHT'],
    colors: ['BLACK', 'CHARCOAL', 'SLATE'],
    featured: true,
    bestseller: true,
  },
  {
    name: 'NIGHTFALL OVERSIZED HOODIE',
    nameHy: 'NIGHTFALL ՕՎԵՐՍԱՅԶ ՀՈՒԴԻ',
    slug: 'nightfall-oversized-hoodie',
    kind: 'hoodie',
    type: 'HOODIE',
    category: 'hoodies',
    basePrice: 28000,
    description: 'The widest cut in the range. Long body, deep hood, and a back panel large enough for a full composition.',
    descriptionHy: 'Ամենալայն կտրվածքը հավաքածուում։ Երկար իրան, խորը գլխարկ և լայն թիկունք՝ ամբողջական կոմպոզիցիայի համար։',
    materials: '100% brushed cotton, 450 GSM',
    materialsHy: '100% խոզանակված բամբակ, 450 գ/մ²',
    badges: ['OVERSIZED'],
    colors: ['BLACK', 'CHARCOAL', 'BONE'],
    featured: true,
  },
  {
    name: 'APEX T-SHIRT',
    nameHy: 'APEX ՇԱՊԻԿ',
    slug: 'apex-t-shirt',
    kind: 'tee',
    type: 'T_SHIRT',
    category: 't-shirts',
    basePrice: 11500,
    description: 'A straight 240 GSM tee with a ribbed collar that holds. The baseline piece everything else is measured against.',
    descriptionHy: '240 գրամանոց ուղիղ շապիկ՝ ամուր օձիքով։ Հենակետային կտորը, որով չափվում է մնացածը։',
    materials: '100% combed cotton, 240 GSM',
    materialsHy: '100% սանրված բամբակ, 240 գ/մ²',
    badges: [],
    colors: ['BLACK', 'BONE', 'CHARCOAL', 'SLATE'],
    bestseller: true,
  },
  {
    name: 'ԳԻՇԵՐԸ ՄԵՐՆ Է TEE',
    nameHy: 'ԳԻՇԵՐԸ ՄԵՐՆ Է ՇԱՊԻԿ',
    slug: 'gishere-mern-e-tee',
    kind: 'tee',
    type: 'T_SHIRT',
    category: 't-shirts',
    basePrice: 12500,
    description: 'Armenian type, set large across the chest. Print it as it comes, or clear it and put your own words there.',
    descriptionHy: 'Հայերեն տառատեսակ՝ մեծ դրվածքով կրծքին։ Տպիր այսպես կամ մաքրիր և գրիր քոնը։',
    materials: '100% combed cotton, 240 GSM',
    materialsHy: '100% սանրված բամբակ, 240 գ/մ²',
    badges: ['ARMENIAN TYPE'],
    colors: ['BLACK', 'BONE'],
    featured: true,
  },
  {
    name: 'MONUMENT OVERSIZED TEE',
    nameHy: 'MONUMENT ՕՎԵՐՍԱՅԶ ՇԱՊԻԿ',
    slug: 'monument-oversized-tee',
    kind: 'oversized',
    type: 'OVERSIZED',
    category: 'oversized',
    basePrice: 14000,
    description: 'Boxed 280 GSM body with dropped shoulders and the largest print area we offer on a tee.',
    descriptionHy: '280 գրամանոց ուղղանկյուն իրան՝ իջեցված ուսերով և մեր ամենամեծ տպագրական տարածքով։',
    materials: '100% cotton, 280 GSM',
    materialsHy: '100% բամբակ, 280 գ/մ²',
    badges: ['LARGEST PRINT'],
    colors: ['BLACK', 'BONE', 'BEIGE', 'SLATE'],
    bestseller: true,
  },
  {
    name: 'VOID SWEATSHIRT',
    nameHy: 'VOID ՍՎԻՏՇՈԹ',
    slug: 'void-sweatshirt',
    kind: 'sweatshirt',
    type: 'SWEATSHIRT',
    category: 'sweatshirts',
    basePrice: 19500,
    description: 'Crewneck in 380 GSM loopback. Flat front, clean shoulders, nothing competing with the artwork.',
    descriptionHy: 'Կլոր վզնոց՝ 380 գրամանոց լուփբեք գործվածքից։ Հարթ դիմային մաս՝ առանց ավելորդ դետալների։',
    materials: '85% cotton / 15% polyester, 380 GSM',
    materialsHy: '85% բամբակ / 15% պոլիեսթեր, 380 գ/մ²',
    badges: [],
    colors: ['BLACK', 'CHARCOAL', 'BEIGE'],
  },
  {
    name: 'ARARAT SIGNAL HOODIE',
    nameHy: 'ԱՐԱՐԱՏ ՀՈՒԴԻ',
    slug: 'ararat-signal-hoodie',
    kind: 'hoodie',
    type: 'HOODIE',
    category: 'hoodies',
    basePrice: 25000,
    description: 'Mid-weight fleece cut for layering. Named for the line on the horizon you can see from most of the city.',
    descriptionHy: 'Միջին խտության ֆլիս՝ շերտավոր հագնվելու համար։ Անվանված այն գծի պատվին, որ երևում է քաղաքի գրեթե ամեն կետից։',
    materials: '80% cotton / 20% polyester, 380 GSM',
    materialsHy: '80% բամբակ / 20% պոլիեսթեր, 380 գ/մ²',
    badges: [],
    colors: ['CHARCOAL', 'SLATE', 'BONE'],
  },
  {
    name: 'STATIC CREWNECK',
    nameHy: 'STATIC ՍՎԻՏՇՈԹ',
    slug: 'static-crewneck',
    kind: 'sweatshirt',
    type: 'SWEATSHIRT',
    category: 'sweatshirts',
    basePrice: 18000,
    description: 'Boxier crewneck with ribbed cuffs and hem. Holds a heavy front print without pulling.',
    descriptionHy: 'Ավելի ուղղանկյուն սվիտշոթ՝ ռետինե բռունցքներով և ներքևով։ Պահում է ծանր տպագրությունը առանց ձգվելու։',
    materials: '100% cotton, 400 GSM',
    materialsHy: '100% բամբակ, 400 գ/մ²',
    badges: [],
    colors: ['BLACK', 'BONE', 'SLATE'],
  },
]

export const SIZES_FOR = (type: string): Array<'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL'> =>
  type === 'HOODIE' || type === 'SWEATSHIRT' ? ['S', 'M', 'L', 'XL', 'XXL'] : ['XS', 'S', 'M', 'L', 'XL', 'XXL']

/** Larger sizes cost more to make; the surcharge is data, not a hardcoded UI rule. */
export const SIZE_MODIFIER: Record<string, number> = { XS: 0, S: 0, M: 0, L: 0, XL: 500, XXL: 1000 }
