/** Armenian for the product badges, which are stored in English. Unknown ones pass through. */
const HY: Record<string, string> = {
  LONGLINE: 'Երկար',
  'SHERPA LINED': 'Տաք աստառով',
  LEATHER: 'Կաշի',
  SUEDE: 'Թավշակաշի',
  PACKABLE: 'Ծալվող',
  'WOOL BLEND': 'Բրդախառն',
  OVERSIZED: 'Լայն',
  'LARGEST PRINT': 'Ամենամեծ տպագրություն',
  INSULATED: 'Տաքացված',
  HOODED: 'Գլխարկով',
  HEAVYWEIGHT: 'Հաստ կտոր',
  'ARMENIAN TYPE': 'Հայերեն տառեր',
}

/** The care notes the catalogue ships with. Text an admin writes is shown as written. */
const CARE_HY: Record<string, string> = {
  'Follow the garment label. Do not tumble dry.': 'Հետևիր հագուստի պիտակի ցուցումներին։ Մի չորացրու չորանոցով։',
  'Wash inside out at 30 degrees. Do not tumble dry. Do not iron the print.':
    'Լվա շրջած՝ 30 աստիճանով։ Մի չորացրու չորանոցով։ Մի արդուկիր տպված մասը։',
}

export const careLabel = (care: string, isHy: boolean) => (isHy ? (CARE_HY[care.trim()] ?? care) : care)

export const badgeLabel = (badge: string, isHy: boolean) => (isHy ? (HY[badge.toUpperCase()] ?? badge) : badge)
