/** Parts of a garment that are printed apart. Left and right are those of the person wearing it. */
export const PRINT_REGIONS = ['FRONT', 'BACK', 'LEFT_SLEEVE', 'RIGHT_SLEEVE', 'LEFT_SIDE', 'RIGHT_SIDE', 'HOOD'] as const
export type PrintRegion = (typeof PRINT_REGIONS)[number]

/** What the studio may say about one piece of artwork; without it the place on the garment decides. */
export const PLACED_REGIONS = ['LEFT_SLEEVE', 'RIGHT_SLEEVE', 'LEFT_SIDE', 'RIGHT_SIDE'] as const
export type PlacedRegion = (typeof PLACED_REGIONS)[number]

export const PRINT_METHODS = ['DTF', 'DTG', 'SUBLIMATION', 'SCREEN', 'CUT_AND_SEW', 'ALL_OVER'] as const
export type PrintMethod = (typeof PRINT_METHODS)[number]

/** Garment measurements in millimetres, laid flat. All are optional: an unknown one is left empty, never guessed. */
export const MEASURES = [
  'garmentWidth', 'garmentHeight', 'chestWidth', 'shoulderWidth', 'sleeveLength', 'sleeveWidth', 'cuffCircumference', 'collarDepth',
  'frontPrintWidth', 'frontPrintHeight', 'backPrintWidth', 'backPrintHeight', 'sleevePrintWidth', 'sleevePrintHeight',
  'sidePrintWidth', 'sidePrintHeight', 'hoodPrintWidth', 'hoodPrintHeight',
] as const
export type Measure = (typeof MEASURES)[number]
export type SizeMeasures = Partial<Record<Measure, number>>

/** The two numbers without which a size has not been measured at all. */
export const isMeasured = (size?: SizeMeasures): boolean => Boolean(size?.garmentWidth && size.garmentHeight)

export interface ProductionProfile {
  /** Grows with every change, so an order says which one it was made with. */
  version: number
  /** The shop has checked the sizes against a real garment and a real print. */
  calibrated: boolean
  calibratedAt?: Date
  calibratedBy?: string
  /** Numbers made up for trying the system out. They are never approved for printing by themselves. */
  demonstration: boolean
  method: PrintMethod
  ppi: number
  /** Files are turned over like in a mirror. Off when the printer's own program does it. */
  mirrored: boolean
  whiteUnderbase: boolean
  /** The widest and longest the printer takes. */
  maxWidthMm?: number
  maxHeightMm?: number
  /** The garment is sewn from pieces that include separate side panels. */
  sidePanels: boolean
  sizes: Record<string, SizeMeasures>
}

export const DEFAULT_PROFILE: ProductionProfile = {
  version: 0,
  calibrated: false,
  demonstration: false,
  method: 'DTF',
  ppi: 300,
  mirrored: false,
  whiteUnderbase: false,
  sidePanels: false,
  sizes: {},
}

export type Severity = 'ERROR' | 'CRITICAL' | 'WARNING' | 'INFO'

export interface Finding {
  code: string
  severity: Severity
  region?: string
  hy: string
  en: string
  actual?: string
  expected?: string
  fixHy?: string
  fixEn?: string
}

/** GREEN may be printed, YELLOW waits for a person to look, RED cannot be printed as it is. */
export type PrintStatus = 'GREEN' | 'YELLOW' | 'RED'
