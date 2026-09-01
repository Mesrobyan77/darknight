/**
 * The outerwear and knitwear line.
 *
 * Every entry maps to one garment cut out of the supplied contact sheet by
 * `tsx tools/sheet.ts`. The `tile` field is the filename that tool produced, so the
 * catalogue and the imagery cannot drift apart: if a tile is missing the seed says so
 * rather than creating a product with no photograph.
 *
 * These are photographed garments, not generated mockups. No print area has been
 * calibrated against them, so `customization` is off for the whole line — offering the
 * studio here would place artwork at a position nobody has verified.
 */

export interface OuterwearColor {
  key: string
  color: string
  colorHy: string
  colorHex: string
}

/** Colours read off the garments themselves, extending the core five. */
export const OUTERWEAR_COLORS: Record<string, OuterwearColor> = {
  NAVY: { key: 'NAVY', color: 'Navy', colorHy: 'Մուգ կապույտ', colorHex: '#1c2434' },
  OLIVE: { key: 'OLIVE', color: 'Olive', colorHy: 'Ձիթապտղի', colorHex: '#4a4a33' },
  RUST: { key: 'RUST', color: 'Rust', colorHy: 'Ժանգագույն', colorHex: '#a2502a' },
  CAMEL: { key: 'CAMEL', color: 'Camel', colorHy: 'Ուղտագույն', colorHex: '#b08a5c' },
  BURGUNDY: { key: 'BURGUNDY', color: 'Burgundy', colorHy: 'Բորդո', colorHex: '#5c2230' },
  BROWN: { key: 'BROWN', color: 'Brown', colorHy: 'Շագանակագույն', colorHex: '#5b3d2a' },
  DENIM: { key: 'DENIM', color: 'Denim', colorHy: 'Ջինսե', colorHex: '#5b7699' },
  STONE: { key: 'STONE', color: 'Stone', colorHy: 'Քարագույն', colorHex: '#cfc6b4' },
  BLACK: { key: 'BLACK', color: 'Black', colorHy: 'Սև', colorHex: '#0b0b0b' },
  CHARCOAL: { key: 'CHARCOAL', color: 'Charcoal', colorHy: 'Ածխագույն', colorHex: '#3a3a3c' },
  GREY: { key: 'GREY', color: 'Grey', colorHy: 'Մոխրագույն', colorHex: '#8a8a8d' },
}

export const OUTERWEAR_CATEGORIES = [
  {
    name: 'Parkas & Puffers',
    nameHy: 'Բաճկոններ և պարկաներ',
    slug: 'parkas',
    description: 'Insulated, hooded, built for a Yerevan winter',
    descriptionHy: 'Տաքացված, գլխարկով՝ երևանյան ձմեռի համար',
    sortOrder: 5,
  },
  {
    name: 'Jackets',
    nameHy: 'Բաճկոններ',
    slug: 'jackets',
    description: 'Bombers, truckers, leather and shirt jackets',
    descriptionHy: 'Բոմբերներ, ջինսե, կաշվե և վերնաշապիկ-բաճկոններ',
    sortOrder: 6,
  },
  {
    name: 'Coats',
    nameHy: 'Վերարկուներ',
    slug: 'coats',
    description: 'Long wool silhouettes, cut clean',
    descriptionHy: 'Երկար բրդե ուրվագծեր՝ մաքուր կտրվածքով',
    sortOrder: 7,
  },
  {
    name: 'Knitwear',
    nameHy: 'Տրիկոտաժ',
    slug: 'knitwear',
    description: 'Crewnecks, zip-throughs and fleece',
    descriptionHy: 'Կլոր վզնոց, կայծակաճարմանդ և ֆլիս',
    sortOrder: 8,
  },
]

export interface OuterwearProduct {
  /** Filename produced by tools/sheet.ts. */
  tile: string
  name: string
  nameHy: string
  slug: string
  type: 'JACKET' | 'COAT' | 'KNITWEAR'
  category: string
  colorKey: string
  basePrice: number
  compareAtPrice?: number
  materials: string
  materialsHy: string
  badges?: string[]
  featured?: boolean
  bestseller?: boolean
}

const PADDED = { materials: 'Recycled polyester shell, insulated fill', materialsHy: 'Վերամշակված պոլիեսթեր, տաքացված միջուկ' }
const WOOL = { materials: 'Wool blend, fully lined', materialsHy: 'Բրդե խառնուրդ, ամբողջական աստառ' }
const COTTON = { materials: 'Cotton twill, brushed lining', materialsHy: 'Բամբակե թվիլ, խոզանակված աստառ' }
const KNIT = { materials: 'Fine-gauge cotton knit', materialsHy: 'Բարակ գործվածքով բամբակ' }
const FLEECE = { materials: 'Brushed sherpa fleece', materialsHy: 'Խոզանակված շերպա ֆլիս' }
const LEATHER = { materials: 'Full-grain leather, quilted lining', materialsHy: 'Բնական կաշի, ծածկագծված աստառ' }
const DENIM_FABRIC = { materials: 'Rigid cotton denim', materialsHy: 'Կոշտ բամբակե ջինս' }

export const OUTERWEAR: OuterwearProduct[] = [
  /* ------------------------------- Row 1 ------------------------------- */
  { tile: 'garment-r1c01.png', name: 'RIDGE HOODED PUFFER', nameHy: 'RIDGE ՓԱՓՈՒԿ ԲԱՃԿՈՆ', slug: 'ridge-hooded-puffer', type: 'JACKET', category: 'parkas', colorKey: 'NAVY', basePrice: 58000, compareAtPrice: 68000, ...PADDED, badges: ['INSULATED'], featured: true },
  { tile: 'garment-r1c02.png', name: 'BASIN PARKA', nameHy: 'BASIN ՊԱՐԿԱ', slug: 'basin-parka', type: 'JACKET', category: 'parkas', colorKey: 'STONE', basePrice: 64000, ...PADDED, badges: ['HOODED'] },
  { tile: 'garment-r1c03.png', name: 'SENTINEL FUR-HOOD PARKA', nameHy: 'SENTINEL ՄՈՒՇՏԱԿԱՎՈՐ ՊԱՐԿԱ', slug: 'sentinel-fur-hood-parka', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 72000, compareAtPrice: 84000, ...PADDED, badges: ['LONGLINE'], bestseller: true },
  { tile: 'garment-r1c04.png', name: 'FIELD JACKET', nameHy: 'ԴԱՇՏԱՅԻՆ ԲԱՃԿՈՆ', slug: 'field-jacket-olive', type: 'JACKET', category: 'jackets', colorKey: 'OLIVE', basePrice: 46000, ...COTTON },
  { tile: 'garment-r1c05.png', name: 'CASING LEATHER BOMBER', nameHy: 'CASING ԿԱՇՎԵ ԲՈՄԲԵՐ', slug: 'casing-leather-bomber', type: 'JACKET', category: 'jackets', colorKey: 'BLACK', basePrice: 95000, ...LEATHER, badges: ['LEATHER'], featured: true },
  { tile: 'garment-r1c06.png', name: 'EMBER HOODED JACKET', nameHy: 'EMBER ԳԼԽԱՐԿՈՎ ԲԱՃԿՈՆ', slug: 'ember-hooded-jacket', type: 'JACKET', category: 'parkas', colorKey: 'RUST', basePrice: 54000, ...PADDED },
  { tile: 'garment-r1c07.png', name: 'HERRING WOOL JACKET', nameHy: 'HERRING ԲՐԴԵ ԲԱՃԿՈՆ', slug: 'herring-wool-jacket', type: 'JACKET', category: 'jackets', colorKey: 'GREY', basePrice: 62000, ...WOOL },
  { tile: 'garment-r1c08.png', name: 'MERIDIAN OVERCOAT', nameHy: 'MERIDIAN ՎԵՐԱՐԿՈՒ', slug: 'meridian-overcoat', type: 'COAT', category: 'coats', colorKey: 'GREY', basePrice: 78000, ...WOOL, badges: ['WOOL BLEND'] },
  { tile: 'garment-r1c09.png', name: 'GRANITE OVERCOAT', nameHy: 'GRANITE ՎԵՐԱՐԿՈՒ', slug: 'granite-overcoat', type: 'COAT', category: 'coats', colorKey: 'CHARCOAL', basePrice: 78000, ...WOOL },
  { tile: 'garment-r1c10.png', name: 'RANGE SHEARLING JACKET', nameHy: 'RANGE ՄՈՒՇՏԱԿ ԲԱՃԿՈՆ', slug: 'range-shearling-jacket', type: 'JACKET', category: 'jackets', colorKey: 'OLIVE', basePrice: 68000, ...COTTON, badges: ['SHERPA LINED'] },
  { tile: 'garment-r1c11.png', name: 'CIRCUIT BOMBER', nameHy: 'CIRCUIT ԲՈՄԲԵՐ', slug: 'circuit-bomber', type: 'JACKET', category: 'jackets', colorKey: 'NAVY', basePrice: 44000, ...COTTON },
  { tile: 'garment-r1c12.png', name: 'HOMESTEAD SHERPA TRUCKER', nameHy: 'HOMESTEAD ՇԵՐՊԱ ԲԱՃԿՈՆ', slug: 'homestead-sherpa-trucker', type: 'JACKET', category: 'jackets', colorKey: 'BROWN', basePrice: 52000, ...FLEECE },
  { tile: 'garment-r1c13.png', name: 'BASELINE HOODED KNIT', nameHy: 'BASELINE ԳԼԽԱՐԿՈՎ ՏՐԻԿՈՏԱԺ', slug: 'baseline-hooded-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'NAVY', basePrice: 24000, ...KNIT },

  /* ------------------------------- Row 2 ------------------------------- */
  { tile: 'garment-r2c01.png', name: 'THICKET PUFFER', nameHy: 'THICKET ԲԱՃԿՈՆ', slug: 'thicket-puffer', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 56000, ...PADDED },
  { tile: 'garment-r2c02.png', name: 'DRIFT QUILTED PUFFER', nameHy: 'DRIFT ԾԱԾԿԱԳԾՎԱԾ ԲԱՃԿՈՆ', slug: 'drift-quilted-puffer', type: 'JACKET', category: 'parkas', colorKey: 'NAVY', basePrice: 52000, ...PADDED, bestseller: true },
  { tile: 'garment-r2c03.png', name: 'OUTPOST PARKA', nameHy: 'OUTPOST ՊԱՐԿԱ', slug: 'outpost-parka', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 69000, ...PADDED, badges: ['LONGLINE'] },
  { tile: 'garment-r2c04.png', name: 'KILN HOODED JACKET', nameHy: 'KILN ԳԼԽԱՐԿՈՎ ԲԱՃԿՈՆ', slug: 'kiln-hooded-jacket', type: 'JACKET', category: 'parkas', colorKey: 'CAMEL', basePrice: 54000, ...COTTON },
  { tile: 'garment-r2c05.png', name: 'ASHEN HOODED JACKET', nameHy: 'ASHEN ԳԼԽԱՐԿՈՎ ԲԱՃԿՈՆ', slug: 'ashen-hooded-jacket', type: 'JACKET', category: 'parkas', colorKey: 'CHARCOAL', basePrice: 51000, ...COTTON },
  { tile: 'garment-r2c06.png', name: 'HARBOUR ZIP JACKET', nameHy: 'HARBOUR ԿԱՅԾԱԿԱՃԱՐՄԱՆԴՈՎ ԲԱՃԿՈՆ', slug: 'harbour-zip-jacket', type: 'JACKET', category: 'jackets', colorKey: 'NAVY', basePrice: 43000, ...COTTON },
  { tile: 'garment-r2c07.png', name: 'VECTOR LIGHT PUFFER', nameHy: 'VECTOR ԹԵԹԵՎ ԲԱՃԿՈՆ', slug: 'vector-light-puffer', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 47000, ...PADDED, badges: ['PACKABLE'] },
  { tile: 'garment-r2c08.png', name: 'CELLAR CREWNECK KNIT', nameHy: 'CELLAR ԿԼՈՐ ՎԶՆՈՑ', slug: 'cellar-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'BURGUNDY', basePrice: 21000, ...KNIT },
  { tile: 'garment-r2c09.png', name: 'YARD SHERPA TRUCKER', nameHy: 'YARD ՇԵՐՊԱ ՋԻՆՍԵ ԲԱՃԿՈՆ', slug: 'yard-sherpa-trucker', type: 'JACKET', category: 'jackets', colorKey: 'DENIM', basePrice: 49000, ...DENIM_FABRIC, badges: ['SHERPA LINED'], featured: true },
  { tile: 'garment-r2c10.png', name: 'WORKSHOP CORD JACKET', nameHy: 'WORKSHOP ՎԵԼՎԵՏ ԲԱՃԿՈՆ', slug: 'workshop-cord-jacket', type: 'JACKET', category: 'jackets', colorKey: 'CAMEL', basePrice: 47000, ...COTTON },
  { tile: 'garment-r2c11.png', name: 'STANDARD CREWNECK KNIT', nameHy: 'STANDARD ԿԼՈՐ ՎԶՆՈՑ', slug: 'standard-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'GREY', basePrice: 19500, ...KNIT, bestseller: true },
  { tile: 'garment-r2c12.png', name: 'FORGE CREWNECK KNIT', nameHy: 'FORGE ԿԼՈՐ ՎԶՆՈՑ', slug: 'forge-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'RUST', basePrice: 19500, ...KNIT },
  { tile: 'garment-r2c13.png', name: 'DEPTH CREWNECK KNIT', nameHy: 'DEPTH ԿԼՈՐ ՎԶՆՈՑ', slug: 'depth-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'NAVY', basePrice: 19500, ...KNIT },

  /* ------------------------------- Row 3 ------------------------------- */
  { tile: 'garment-r3c01.png', name: 'CARRIER QUILTED JACKET', nameHy: 'CARRIER ԾԱԾԿԱԳԾՎԱԾ ԲԱՃԿՈՆ', slug: 'carrier-quilted-jacket', type: 'JACKET', category: 'jackets', colorKey: 'NAVY', basePrice: 45000, ...PADDED },
  { tile: 'garment-r3c02.png', name: 'DUNE FLEECE ZIP', nameHy: 'DUNE ՖԼԻՍ ԲԱՃԿՈՆ', slug: 'dune-fleece-zip', type: 'KNITWEAR', category: 'knitwear', colorKey: 'CAMEL', basePrice: 28000, ...FLEECE },
  { tile: 'garment-r3c03.png', name: 'KILNSTONE OVERSHIRT', nameHy: 'KILNSTONE ՎԵՐՆԱՇԱՊԻԿ', slug: 'kilnstone-overshirt', type: 'JACKET', category: 'jackets', colorKey: 'RUST', basePrice: 32000, ...WOOL },
  { tile: 'garment-r3c04.png', name: 'PITCH TRUCKER JACKET', nameHy: 'PITCH ՋԻՆՍԵ ԲԱՃԿՈՆ', slug: 'pitch-trucker-jacket', type: 'JACKET', category: 'jackets', colorKey: 'BLACK', basePrice: 41000, ...DENIM_FABRIC },
  { tile: 'garment-r3c05.png', name: 'VESSEL ZIP KNIT', nameHy: 'VESSEL ԿԱՅԾԱԿԱՃԱՐՄԱՆԴՈՎ ՏՐԻԿՈՏԱԺ', slug: 'vessel-zip-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'BURGUNDY', basePrice: 23000, ...KNIT },
  { tile: 'garment-r3c06.png', name: 'NOCTURNE LONG COAT', nameHy: 'NOCTURNE ԵՐԿԱՐ ՎԵՐԱՐԿՈՒ', slug: 'nocturne-long-coat', type: 'COAT', category: 'coats', colorKey: 'BLACK', basePrice: 84000, ...WOOL, featured: true },
  { tile: 'garment-r3c07.png', name: 'CLARET LONG COAT', nameHy: 'CLARET ԵՐԿԱՐ ՎԵՐԱՐԿՈՒ', slug: 'claret-long-coat', type: 'COAT', category: 'coats', colorKey: 'BURGUNDY', basePrice: 84000, compareAtPrice: 96000, ...WOOL },
  { tile: 'garment-r3c08.png', name: 'GRAPHITE CREWNECK KNIT', nameHy: 'GRAPHITE ԿԼՈՐ ՎԶՆՈՑ', slug: 'graphite-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'CHARCOAL', basePrice: 19500, ...KNIT },
  { tile: 'garment-r3c09.png', name: 'SIGNAL COACH JACKET', nameHy: 'SIGNAL ԲԱՃԿՈՆ', slug: 'signal-coach-jacket', type: 'JACKET', category: 'jackets', colorKey: 'BLACK', basePrice: 44000, ...COTTON },
  { tile: 'garment-r3c10.png', name: 'LATTICE QUILTED JACKET', nameHy: 'LATTICE ԾԱԾԿԱԳԾՎԱԾ ԲԱՃԿՈՆ', slug: 'lattice-quilted-jacket', type: 'JACKET', category: 'jackets', colorKey: 'BLACK', basePrice: 46000, ...PADDED },
  { tile: 'garment-r3c11.png', name: 'SLATEWORK OVERSHIRT', nameHy: 'SLATEWORK ՎԵՐՆԱՇԱՊԻԿ', slug: 'slatework-overshirt', type: 'JACKET', category: 'jackets', colorKey: 'CHARCOAL', basePrice: 31000, ...COTTON },
  { tile: 'garment-r3c12.png', name: 'THICKETMOSS OVERSHIRT', nameHy: 'THICKETMOSS ՎԵՐՆԱՇԱՊԻԿ', slug: 'thicketmoss-overshirt', type: 'JACKET', category: 'jackets', colorKey: 'OLIVE', basePrice: 31000, ...COTTON },
  { tile: 'garment-r3c13.png', name: 'TANNERY SHEARLING JACKET', nameHy: 'TANNERY ՄՈՒՇՏԱԿ ԲԱՃԿՈՆ', slug: 'tannery-shearling-jacket', type: 'JACKET', category: 'jackets', colorKey: 'BROWN', basePrice: 88000, ...LEATHER, badges: ['LEATHER'] },

  /* ------------------------------- Row 4 ------------------------------- */
  { tile: 'garment-r4c01.png', name: 'MERIDIAN HOODED PUFFER', nameHy: 'MERIDIAN ԳԼԽԱՐԿՈՎ ԲԱՃԿՈՆ', slug: 'meridian-hooded-puffer', type: 'JACKET', category: 'parkas', colorKey: 'NAVY', basePrice: 57000, ...PADDED },
  { tile: 'garment-r4c02.png', name: 'CANOPY PARKA', nameHy: 'CANOPY ՊԱՐԿԱ', slug: 'canopy-parka', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 66000, ...PADDED },
  { tile: 'garment-r4c03.png', name: 'ASH CREWNECK KNIT', nameHy: 'ASH ԿԼՈՐ ՎԶՆՈՑ', slug: 'ash-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'GREY', basePrice: 19500, ...KNIT },
  { tile: 'garment-r4c04.png', name: 'MIDNIGHT CREWNECK KNIT', nameHy: 'MIDNIGHT ԿԼՈՐ ՎԶՆՈՑ', slug: 'midnight-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'NAVY', basePrice: 19500, ...KNIT, bestseller: true },
  { tile: 'garment-r4c05.png', name: 'YARDLINE DENIM JACKET', nameHy: 'YARDLINE ՋԻՆՍԵ ԲԱՃԿՈՆ', slug: 'yardline-denim-jacket', type: 'JACKET', category: 'jackets', colorKey: 'DENIM', basePrice: 42000, ...DENIM_FABRIC },
  { tile: 'garment-r4c06.png', name: 'LONGFIELD PARKA', nameHy: 'LONGFIELD ՊԱՐԿԱ', slug: 'longfield-parka', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 71000, ...PADDED, badges: ['LONGLINE'] },
  { tile: 'garment-r4c07.png', name: 'PISTON LEATHER JACKET', nameHy: 'PISTON ԿԱՇՎԵ ԲԱՃԿՈՆ', slug: 'piston-leather-jacket', type: 'JACKET', category: 'jackets', colorKey: 'BLACK', basePrice: 98000, ...LEATHER, badges: ['LEATHER'] },
  { tile: 'garment-r4c08.png', name: 'KILNFIRE FLEECE ZIP', nameHy: 'KILNFIRE ՖԼԻՍ ԲԱՃԿՈՆ', slug: 'kilnfire-fleece-zip', type: 'KNITWEAR', category: 'knitwear', colorKey: 'RUST', basePrice: 28000, ...FLEECE },
  { tile: 'garment-r4c09.png', name: 'STATIC QUARTER-ZIP', nameHy: 'STATIC ՔԱՌՈՐԴ ԿԱՅԾԱԿԱՃԱՐՄԱՆԴ', slug: 'static-quarter-zip', type: 'KNITWEAR', category: 'knitwear', colorKey: 'GREY', basePrice: 26000, ...FLEECE },
  { tile: 'garment-r4c10.png', name: 'TRACE LIGHT PUFFER', nameHy: 'TRACE ԹԵԹԵՎ ԲԱՃԿՈՆ', slug: 'trace-light-puffer', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 46000, ...PADDED, badges: ['PACKABLE'] },
  { tile: 'garment-r4c11.png', name: 'ANCHOR ZIP JACKET', nameHy: 'ANCHOR ԿԱՅԾԱԿԱՃԱՐՄԱՆԴՈՎ ԲԱՃԿՈՆ', slug: 'anchor-zip-jacket', type: 'JACKET', category: 'jackets', colorKey: 'NAVY', basePrice: 43000, ...COTTON },
  { tile: 'garment-r4c12.png', name: 'VOID FLEECE ZIP', nameHy: 'VOID ՖԼԻՍ ԲԱՃԿՈՆ', slug: 'void-fleece-zip', type: 'KNITWEAR', category: 'knitwear', colorKey: 'BLACK', basePrice: 27000, ...FLEECE },
  { tile: 'garment-r4c13.png', name: 'CINDER PUFFER', nameHy: 'CINDER ԲԱՃԿՈՆ', slug: 'cinder-puffer', type: 'JACKET', category: 'parkas', colorKey: 'CHARCOAL', basePrice: 53000, ...PADDED },

  /* ------------------------------- Row 5 ------------------------------- */
  { tile: 'garment-r5c01.png', name: 'COPPER CREWNECK KNIT', nameHy: 'COPPER ԿԼՈՐ ՎԶՆՈՑ', slug: 'copper-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'RUST', basePrice: 19500, ...KNIT },
  { tile: 'garment-r5c02.png', name: 'SLATE CREWNECK KNIT', nameHy: 'SLATE ԿԼՈՐ ՎԶՆՈՑ', slug: 'slate-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'CHARCOAL', basePrice: 19500, ...KNIT },
  { tile: 'garment-r5c03.png', name: 'NIGHTSHIFT ZIP HOODIE', nameHy: 'NIGHTSHIFT ԿԱՅԾԱԿԱՃԱՐՄԱՆԴՈՎ ՀՈՒԴԻ', slug: 'nightshift-zip-hoodie', type: 'KNITWEAR', category: 'knitwear', colorKey: 'NAVY', basePrice: 26000, ...KNIT },
  { tile: 'garment-r5c04.png', name: 'BRICKWORK HOODED JACKET', nameHy: 'BRICKWORK ԳԼԽԱՐԿՈՎ ԲԱՃԿՈՆ', slug: 'brickwork-hooded-jacket', type: 'JACKET', category: 'parkas', colorKey: 'BURGUNDY', basePrice: 52000, ...PADDED },
  { tile: 'garment-r5c05.png', name: 'BIVOUAC PARKA', nameHy: 'BIVOUAC ՊԱՐԿԱ', slug: 'bivouac-parka', type: 'JACKET', category: 'parkas', colorKey: 'OLIVE', basePrice: 74000, compareAtPrice: 86000, ...PADDED, badges: ['LONGLINE'], featured: true },
  { tile: 'garment-r5c06.png', name: 'CELLARDOOR BOMBER', nameHy: 'CELLARDOOR ԲՈՄԲԵՐ', slug: 'cellardoor-bomber', type: 'JACKET', category: 'jackets', colorKey: 'BURGUNDY', basePrice: 51000, ...FLEECE, badges: ['SHERPA LINED'] },
  { tile: 'garment-r5c07.png', name: 'GRAIN TRUCKER JACKET', nameHy: 'GRAIN ՋԻՆՍԵ ԲԱՃԿՈՆ', slug: 'grain-trucker-jacket', type: 'JACKET', category: 'jackets', colorKey: 'CHARCOAL', basePrice: 41000, ...DENIM_FABRIC },
  { tile: 'garment-r5c08.png', name: 'DUNELINE SUEDE BOMBER', nameHy: 'DUNELINE ԶԱՄՇԵ ԲՈՄԲԵՐ', slug: 'duneline-suede-bomber', type: 'JACKET', category: 'jackets', colorKey: 'CAMEL', basePrice: 76000, ...LEATHER, badges: ['SUEDE'] },
  { tile: 'garment-r5c09.png', name: 'CHART OXFORD SHIRT', nameHy: 'CHART ՕՔՍՖՈՐԴ ՎԵՐՆԱՇԱՊԻԿ', slug: 'chart-oxford-shirt', type: 'JACKET', category: 'jackets', colorKey: 'NAVY', basePrice: 24000, ...COTTON },
  { tile: 'garment-r5c10.png', name: 'OBSIDIAN OVERCOAT', nameHy: 'OBSIDIAN ՎԵՐԱՐԿՈՒ', slug: 'obsidian-overcoat', type: 'COAT', category: 'coats', colorKey: 'BLACK', basePrice: 82000, ...WOOL, bestseller: true },
  { tile: 'garment-r5c11.png', name: 'TANLINE SUEDE JACKET', nameHy: 'TANLINE ԶԱՄՇԵ ԲԱՃԿՈՆ', slug: 'tanline-suede-jacket', type: 'JACKET', category: 'jackets', colorKey: 'BROWN', basePrice: 79000, ...LEATHER, badges: ['SUEDE'] },
  { tile: 'garment-r5c12.png', name: 'MOSSLINE CREWNECK KNIT', nameHy: 'MOSSLINE ԿԼՈՐ ՎԶՆՈՑ', slug: 'mossline-crewneck-knit', type: 'KNITWEAR', category: 'knitwear', colorKey: 'OLIVE', basePrice: 19500, ...KNIT },
  { tile: 'garment-r5c13.png', name: 'QUARRY QUILTED JACKET', nameHy: 'QUARRY ԾԱԾԿԱԳԾՎԱԾ ԲԱՃԿՈՆ', slug: 'quarry-quilted-jacket', type: 'JACKET', category: 'jackets', colorKey: 'OLIVE', basePrice: 48000, ...PADDED },
]

/** Outerwear runs S–XXL; the surcharge mirrors the printed range. */
export const OUTERWEAR_SIZES: Array<'S' | 'M' | 'L' | 'XL' | 'XXL'> = ['S', 'M', 'L', 'XL', 'XXL']
