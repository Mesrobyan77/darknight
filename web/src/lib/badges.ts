/** Armenian for the product badges, which are stored in English. Unknown ones pass through. */
const HY: Record<string, string> = {
  LONGLINE: 'ԵՐԿԱՐ',
  'SHERPA LINED': 'ՏԱՔ ԱՍՏԱՌՈՎ',
  LEATHER: 'ԿԱՇԻ',
  SUEDE: 'ԹԱՎՇԱԿԱՇԻ',
  PACKABLE: 'ԾԱԼՎՈՂ',
  'WOOL BLEND': 'ԲՐԴԱԽԱՌՆ',
  OVERSIZED: 'ԼԱՅՆ',
  'LARGEST PRINT': 'ԱՄԵՆԱՄԵԾ ՏՊԱԳՐՈՒԹՅՈՒՆ',
  INSULATED: 'ՏԱՔԱՑՎԱԾ',
  HOODED: 'ԳԼԽԱՐԿՈՎ',
  HEAVYWEIGHT: 'ՀԱՍՏ ԿՏՈՐ',
  'ARMENIAN TYPE': 'ՀԱՅԵՐԵՆ ՏԱՌԵՐ',
}

/** The care notes the catalogue ships with. Text an admin writes is shown as written. */
const CARE_HY: Record<string, string> = {
  'Follow the garment label. Do not tumble dry.': 'Հետևիր հագուստի պիտակի ցուցումներին։ Մի չորացրու չորանոցով։',
  'Wash inside out at 30 degrees. Do not tumble dry. Do not iron the print.':
    'Լվա շրջած՝ 30 աստիճանով։ Մի չորացրու չորանոցով։ Մի արդուկիր տպված մասը։',
}

export const careLabel = (care: string, isHy: boolean) => (isHy ? (CARE_HY[care.trim()] ?? care) : care)

export const badgeLabel = (badge: string, isHy: boolean) => (isHy ? (HY[badge.toUpperCase()] ?? badge) : badge)
