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

export const badgeLabel = (badge: string, isHy: boolean) => (isHy ? (HY[badge.toUpperCase()] ?? badge) : badge)
