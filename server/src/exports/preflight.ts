import { createHash } from 'node:crypto'
import type { DesignSnapshot, IOrderItem, ItemProduction } from '../models/OrderItem.js'
import { DEFAULT_PROFILE, isMeasured, type Finding, type PrintStatus, type ProductionProfile } from '../types/production.js'
import type { DesignObject } from '../types/design.js'
import { flatten, planRegions, unit, type RegionPlan } from './regions.js'
import { pixels, possiblePpi } from './regionFiles.js'

/** How sharply one placed picture will print, by its own pixels. */
export interface PictureQuality {
  objectId: string
  assetId: string
  name?: string
  widthMm: number
  heightMm: number
  originalPx: { width: number; height: number }
  originalPpi: { x: number; y: number }
  enhanced?: { width: number; height: number; ppi: { x: number; y: number }; method: 'RESAMPLED'; factor: number }
  requiredPx: { width: number; height: number }
  level: 'EXCELLENT' | 'GOOD' | 'ACCEPTABLE' | 'LOW' | 'CRITICAL'
}

export interface RegionReport {
  id: string
  name: string
  region: string
  side: 'FRONT' | 'BACK'
  widthMm: number
  heightMm: number
  widthPx: number
  heightPx: number
  outputPpi: number
  angle: number
  content: RegionPlan['content']
  pieces: RegionPlan['pieces']
  pictures: PictureQuality[]
  /** The worst of the pictures' own resolutions; absent when there are none. */
  sourcePpi?: number
  /** Where the print goes, in millimetres on a real garment; estimated from the photograph. */
  place: Place
  status: PrintStatus
  findings: Finding[]
}

export interface Place {
  /** The middle of the print and its width, as shares of the width of the garment's photograph. */
  onPhoto?: { x: number; y: number; width: number }
  fromCollarMm?: number
  /** Minus is to the left as one looks at the garment. */
  fromCentreMm?: number
  fromCuffMm?: number
}

export interface SeamLink {
  source: string
  continuation: string
  from: string
  to: string
  sameScale: boolean
  sameTurn: boolean
  /** How much higher or lower the continuation lies, where the fold is at a side. */
  heightDifferenceMm?: number
}

export interface Preflight {
  status: PrintStatus
  /** The status before a person approved it. */
  found: PrintStatus
  approved?: { at: Date; by: string }
  calibrated: boolean
  profile: ProductionProfile
  regions: RegionReport[]
  findings: Finding[]
  seams: SeamLink[]
}

export const LEVELS = [
  { level: 'EXCELLENT', from: 300, hy: 'Գերազանց որակ', en: 'Excellent quality' },
  { level: 'GOOD', from: 200, hy: 'Լավ որակ', en: 'Good quality' },
  { level: 'ACCEPTABLE', from: 150, hy: 'Բավարար որակ', en: 'Acceptable quality' },
  { level: 'LOW', from: 100, hy: 'Ցածր որակ', en: 'Low quality' },
  { level: 'CRITICAL', from: 0, hy: 'Շատ ցածր որակ', en: 'Very low quality' },
] as const

const levelOf = (ppi: number) => LEVELS.find((l) => Math.round(ppi) >= l.from)!.level

/** The frozen design with the larger copies the shop chose to print, if any. The snapshot itself is not touched. */
export function withEnhanced(snapshot: DesignSnapshot, production?: ItemProduction): DesignSnapshot {
  const chosen = new Map((production?.enhanced ?? []).filter((e) => e.use).map((e) => [e.assetId, e]))
  if (!chosen.size) return snapshot
  return {
    ...snapshot,
    assets: snapshot.assets.map((a) => {
      const e = chosen.get(String(a.assetId))
      return e ? { ...a, storageKey: e.storageKey, mime: e.mime, width: e.width, height: e.height } : a
    }),
  }
}

/** Finding where every piece lies means reading the pictures, and the admin's screen, each small
 *  picture on it and the ZIP all ask. An ordered design never changes, so the last answers are kept. */
const planned = new Map<string, ReturnType<typeof planRegions>>()
function plansOf(snapshot: DesignSnapshot) {
  const key = createHash('sha1').update(JSON.stringify(snapshot)).digest('hex')
  let plans = planned.get(key)
  if (!plans) {
    plans = planRegions(snapshot)
    plans.catch(() => planned.delete(key))
    planned.set(key, plans)
    if (planned.size > 8) planned.delete(planned.keys().next().value!)
  }
  return plans
}

const cm = (mm: number) => (Math.round(mm) / 10).toLocaleString('en', { maximumFractionDigits: 1 })
const percent = (share: number) => Math.max(1, Math.round(share * 100)) + '%'

const REGION_HY: Record<string, string> = {
  FRONT: 'դիմաց', BACK: 'հետև', LEFT_SLEEVE: 'ձախ թև', RIGHT_SLEEVE: 'աջ թև', LEFT_SIDE: 'ձախ կողք', RIGHT_SIDE: 'աջ կողք', HOOD: 'գլխարկ',
}
export const regionHy = (region: string) => REGION_HY[region] ?? region
const REGION_EN = (region: string) => region.toLowerCase().replace('_', ' ')

function picturesOf(plan: RegionPlan, original: DesignSnapshot, production: ItemProduction | undefined, ppi: number): PictureQuality[] {
  const mm = unit(plan.snapshot, plan.side)
  const canvas = plan.side === 'FRONT' ? plan.snapshot.front : plan.snapshot.back
  return flatten(canvas.objects).flatMap((o) => {
    if (o.type !== 'image') return []
    const asset = original.assets.find((a) => String(a.assetId) === o.assetId)
    if (!asset) return []
    const widthMm = o.width * o.scaleX * mm
    const heightMm = o.height * o.scaleY * mm
    const over = (w: number, h: number) => ({ x: round(w / (widthMm / 25.4)), y: round(h / (heightMm / 25.4)) })
    const originalPpi = over(asset.width, asset.height)
    const bigger = production?.enhanced?.find((e) => e.assetId === o.assetId && e.use)
    return [{
      objectId: o.id,
      assetId: o.assetId,
      name: o.name,
      widthMm: round(widthMm),
      heightMm: round(heightMm),
      originalPx: { width: asset.width, height: asset.height },
      originalPpi,
      enhanced: bigger && { width: bigger.width, height: bigger.height, ppi: over(bigger.width, bigger.height), method: bigger.method, factor: bigger.factor },
      requiredPx: { width: pixels(widthMm, ppi), height: pixels(heightMm, ppi) },
      // A larger copy holds no more detail, so the level is always that of the original.
      level: levelOf(Math.min(originalPpi.x, originalPpi.y)),
    }]
  })
}

const round = (v: number) => Math.round(v * 10) / 10

/** The print files of an ordered garment: one for each part, as large as the file itself. */
export async function filesOf(snapshot: DesignSnapshot, production: ItemProduction | undefined) {
  const { plans } = await plansOf(withEnhanced(snapshot, production))
  return plans.map((plan) => ({ id: plan.id, region: plan.region, side: plan.side, widthMm: round(plan.widthMm), heightMm: round(plan.heightMm), angle: plan.angle, ...placeOf(plan) }))
}

function placeOf(plan: RegionPlan): Place {
  const { cut, at } = plan
  if (!cut || !at) return {}
  // The photograph is 1000 units wide in this drawing; shares of its width hold for a copy of any size.
  const share = (v: number) => Math.round(v * 10) / 10_000
  const onPhoto = { x: share(at.x), y: share(at.y), width: share(plan.widthMm / cut.mmPerUnit) }
  if (!plan.region.endsWith('SLEEVE')) {
    return {
      onPhoto,
      fromCollarMm: cut.neck === undefined ? undefined : round((at.y - cut.neck) * cut.mmPerUnit - plan.heightMm / 2),
      fromCentreMm: round((at.x - cut.centre) * cut.mmPerUnit),
    }
  }
  const home = cut.homes[plan.region]
  if (!home) return { onPhoto }
  const r = (home.angle * Math.PI) / 180
  const down = -(at.x - home.x) * Math.sin(r) + (at.y - home.y) * Math.cos(r)
  return { onPhoto, fromCuffMm: round((home.cuff - down) * cut.mmPerUnit - plan.heightMm / 2) }
}

function checkRegion(plan: RegionPlan, original: DesignSnapshot, production: ItemProduction | undefined, profile: ProductionProfile, size: string): RegionReport {
  const findings: Finding[] = []
  const add = (finding: Omit<Finding, 'region'>) => findings.push({ ...finding, region: plan.id })
  const outputPpi = possiblePpi(plan, profile.ppi)
  const pictures = picturesOf(plan, original, production, profile.ppi)

  if (outputPpi < profile.ppi) {
    add({
      code: 'OUTPUT_PPI', severity: 'WARNING', actual: outputPpi + ' PPI', expected: profile.ppi + ' PPI',
      hy: 'Տպվածքը շատ մեծ է, PNG ֆայլը ցածր խտությամբ է։', en: 'The print is very large, so the PNG has a lower resolution.',
      fixHy: 'Օգտագործիր PDF-ը, դրա մեջ նկարները իրենց խտությամբ են։', fixEn: 'Use the PDF: pictures keep their own pixels there.',
    })
  }

  for (const p of pictures) {
    const ppi = Math.min(p.originalPpi.x, p.originalPpi.y)
    if (p.level === 'LOW' || p.level === 'CRITICAL' || p.level === 'ACCEPTABLE') {
      const says = LEVELS.find((l) => l.level === p.level)!
      add({
        code: 'SOURCE_PPI',
        severity: p.level === 'CRITICAL' ? 'CRITICAL' : p.level === 'LOW' ? 'WARNING' : 'INFO',
        hy: says.hy + (p.level === 'ACCEPTABLE' ? '։' : '։ Նկարը կարող է մշուշոտ տպվել։'),
        en: says.en + (p.level === 'ACCEPTABLE' ? '.' : '. The picture may print blurred.'),
        actual: p.originalPx.width + ' × ' + p.originalPx.height + ' px, ' + Math.round(ppi) + ' PPI',
        expected: p.requiredPx.width + ' × ' + p.requiredPx.height + ' px, ' + profile.ppi + ' PPI',
        fixHy: 'Խնդրիր հաճախորդից ավելի մեծ նկար կամ փոքրացրու տպվածքը։', fixEn: 'Ask the customer for a larger picture, or print it smaller.',
      })
    }
    const stretch = p.originalPpi.x / p.originalPpi.y
    if (Math.abs(stretch - 1) > 0.03) {
      const wide = stretch < 1
      add({
        code: 'STRETCHED', severity: 'WARNING',
        hy: 'Նկարը ձգված է ' + (wide ? 'լայնքով' : 'բարձրությամբ') + ', համամասնությունը խախտված է։', en: 'The picture is stretched ' + (wide ? 'sideways' : 'upwards') + ': its proportions have changed.',
        actual: (p.widthMm / p.heightMm).toFixed(2) + ' : 1', expected: (p.originalPx.width / p.originalPx.height).toFixed(2) + ' : 1',
        fixHy: 'Հարցրու հաճախորդին՝ դիտմա՞մբ է այդպես։', fixEn: 'Ask the customer whether that is intended.',
      })
    }
    const asset = original.assets.find((a) => String(a.assetId) === p.assetId)
    if (asset?.mime === 'image/jpeg' || asset?.hasTransparency === false) {
      add({ code: 'NO_TRANSPARENCY', severity: 'INFO', hy: 'Նկարը ֆոն ունի և կտպվի ուղղանկյունով։', en: 'The picture has a background and prints as a rectangle.' })
    }
  }

  for (const piece of plan.pieces) {
    const what = piece.text ? '«' + piece.text.slice(0, 30) + '»' : ''
    if (piece.alsoOn.length) {
      add({
        code: 'ACROSS_SEAM', severity: 'WARNING',
        hy: 'Նկարն անցնում է կարի վրայով (' + [plan.region, ...piece.alsoOn].map(regionHy).join(', ') + ') և բաժանված է առանձին ֆայլերի։ ' + what,
        en: 'Artwork crosses a seam (' + [plan.region, ...piece.alsoOn].map(REGION_EN).join(', ') + ') and is split into separate files. ' + what,
        fixHy: 'Տպելուց առաջ ստուգիր՝ մասերը կարի վրա համընկնո՞ւմ են։', fixEn: 'Check that the parts meet at the seam before printing.',
      })
    }
    if (piece.cutShare > 0.01) {
      add({
        code: 'CUT_AT_EDGE', severity: piece.continues ? 'INFO' : 'WARNING',
        hy: piece.continues ? 'Նկարը կտրվում է հագուստի եզրին և շարունակվում մյուս կողմում։ ' + what : 'Նկարի մի մասը (' + percent(piece.cutShare) + ') հագուստից դուրս է և կտրված է, ինչպես հաճախորդը տեսել է։ ' + what,
        en: piece.continues ? 'Artwork is cut at the edge of the garment and carries on on the other side. ' + what : 'Part of the artwork (' + percent(piece.cutShare) + ') is off the garment and is cut, as the customer saw it. ' + what,
        ...(piece.continues ? {} : { fixHy: 'Ամբողջ նկարը «Սկզբնական ֆայլեր» պանակում է։', fixEn: 'The whole picture is in the folder of originals.' }),
      })
    }
    if (piece.overShare > 0.05) {
      add({
        code: 'OVER_SLEEVE', severity: 'WARNING',
        hy: 'Թևի նկարի ' + percent(piece.overShare) + '-ը թևի երևացող մասից դուրս է։ Ֆայլում այն ամբողջական է։', en: percent(piece.overShare) + ' of the sleeve art goes past the part of the sleeve that is seen. It is whole in the file.',
        fixHy: 'Չափիր իրական թևը մինչև տպելը։', fixEn: 'Measure the real sleeve before printing.',
      })
    }
  }

  const same = new Map<string, DesignObject[]>()
  const canvas = plan.side === 'FRONT' ? plan.snapshot.front : plan.snapshot.back
  for (const o of canvas.objects) if ('assetId' in o) same.set(o.assetId, [...(same.get(o.assetId) ?? []), o])
  for (const list of same.values()) {
    if (list.some((a, i) => list.slice(i + 1).some((b) => Math.abs(a.x - b.x) < 24 && Math.abs(a.y - b.y) < 24 && Math.abs(a.scaleX - b.scaleX) < 0.02))) {
      add({ code: 'DUPLICATE', severity: 'WARNING', hy: 'Նույն նկարը երկու անգամ դրված է իրար վրա։', en: 'The same picture lies twice in one place.', fixHy: 'Ստուգիր նախքան տպելը։', fixEn: 'Check before printing.' })
    }
  }

  const measures = profile.sizes[size] ?? {}
  const kind = plan.region === 'FRONT' ? 'front' : plan.region === 'BACK' ? 'back' : plan.region.endsWith('SLEEVE') ? 'sleeve' : plan.region.endsWith('SIDE') ? 'side' : 'hood'
  const limit = {
    width: measures[(kind + 'PrintWidth') as 'frontPrintWidth'],
    height: measures[(kind + 'PrintHeight') as 'frontPrintHeight'],
  }
  if ((limit.width && plan.widthMm > limit.width + 0.5) || (limit.height && plan.heightMm > limit.height + 0.5)) {
    add({
      code: 'OVER_PRINT_AREA', severity: 'WARNING',
      hy: 'Տպվածքը մեծ է այս չափսի համար նշված տպագրական մասից։', en: 'The print is larger than the print area set for this size.',
      actual: cm(plan.widthMm) + ' × ' + cm(plan.heightMm) + ' cm', expected: (limit.width ? cm(limit.width) : '–') + ' × ' + (limit.height ? cm(limit.height) : '–') + ' cm',
    })
  }
  const [short, long] = [Math.min(plan.widthMm, plan.heightMm), Math.max(plan.widthMm, plan.heightMm)]
  if ((profile.maxWidthMm && short > profile.maxWidthMm) || (profile.maxHeightMm && long > profile.maxHeightMm)) {
    add({
      code: 'OVER_PRINTER', severity: 'ERROR', hy: 'Տպվածքը չի տեղավորվում տպիչի մեջ։', en: 'The print does not fit the printer.',
      actual: cm(plan.widthMm) + ' × ' + cm(plan.heightMm) + ' cm', expected: (profile.maxWidthMm ? cm(profile.maxWidthMm) : '–') + ' × ' + (profile.maxHeightMm ? cm(profile.maxHeightMm) : '–') + ' cm',
    })
  }

  return {
    id: plan.id, name: plan.name, region: plan.region, side: plan.side,
    widthMm: plan.widthMm, heightMm: plan.heightMm,
    widthPx: pixels(plan.widthMm, outputPpi), heightPx: pixels(plan.heightMm, outputPpi), outputPpi,
    angle: plan.angle, content: plan.content, pieces: plan.pieces, pictures,
    sourcePpi: pictures.length ? Math.round(Math.min(...pictures.flatMap((p) => [p.originalPpi.x, p.originalPpi.y]))) : undefined,
    place: placeOf(plan), findings, status: statusOf(findings),
  }
}

export const statusOf = (findings: Finding[]): PrintStatus =>
  findings.some((f) => f.severity === 'ERROR') ? 'RED' : findings.some((f) => f.severity !== 'INFO') ? 'YELLOW' : 'GREEN'

/** Pieces that go round to the other side, and whether both halves still agree. */
function seamsOf(snapshot: DesignSnapshot): SeamLink[] {
  const sides = [['FRONT', snapshot.front.objects], ['BACK', snapshot.back.objects]] as const
  const top = (side: 'FRONT' | 'BACK', o: DesignObject) => {
    const area = snapshot.printAreas[side]
    const mm = unit(snapshot, side)
    const spot = area?.placement
    // Both photographs hang in one frame, so heights compare on the photograph.
    return spot && area ? ((spot.topPct / spot.heightPct) * area.heightMm + (o.y + (o.height * o.scaleY) / 2) * mm) : undefined
  }
  return sides.flatMap(([side, list]) =>
    list.filter((o) => o.id.endsWith('-wrap') && !o.hidden).flatMap((wrap) => {
      const way = /-(top|left|right|whole|mirror)-wrap$/.exec(wrap.id)?.[1]
      const [otherSide, others] = sides.find(([s]) => s !== side)!
      const source = others.find((o) => o.id === wrap.id.replace(/-(top|left|right|whole|mirror)-wrap$/, ''))
      if (!source || way === 'whole') return []
      const [a, b] = [top(otherSide, source), top(side, wrap)]
      const turn = way === 'top' ? 180 : way === 'mirror' ? wrap.rotation + source.rotation : 0
      return [{
        source: source.id, continuation: wrap.id, from: otherSide, to: side,
        sameScale: Math.abs(source.width * source.scaleX - wrap.width * wrap.scaleX) < 1 && Math.abs(source.height * source.scaleY - wrap.height * wrap.scaleY) < 1,
        sameTurn: way === 'mirror' ? Math.abs(turn) < 0.5 : Math.abs((((wrap.rotation - source.rotation - turn) % 360) + 540) % 360 - 180) < 0.5,
        heightDifferenceMm: way !== 'top' && a !== undefined && b !== undefined ? round(b - a) : undefined,
      }]
    }),
  )
}

/** Everything a person should know before one ordered garment goes to the printer. */
export async function preflight(item: Pick<IOrderItem, 'designSnapshot' | 'production' | 'snapshot'>): Promise<Preflight & { plans: RegionPlan[] }> {
  const original = item.designSnapshot!
  const profile: ProductionProfile = { ...DEFAULT_PROFILE, ...original.production }
  const findings: Finding[] = []

  const used = new Set(flatten([...original.front.objects, ...original.back.objects]).filter((o) => !o.hidden && (o.type === 'image' || o.type === 'svg')).map((o) => (o as { assetId: string }).assetId))
  const missing = [...used].filter((id) => !original.assets.some((a) => String(a.assetId) === id))
  if (missing.length) {
    findings.push({ code: 'MISSING_ASSET', severity: 'ERROR', hy: 'Դիզայնի նկարներից մեկը չկա։', en: 'A picture of the design is missing.', actual: missing.length + '', expected: '0' })
  }

  const { plans, empty } = await plansOf(withEnhanced(original, item.production))
  const regions = plans.map((plan) => checkRegion(plan, original, item.production, profile, item.snapshot.size))

  for (const e of empty) findings.push({ code: 'EMPTY', severity: 'WARNING', hy: 'Մի տարր դատարկ է և չի տպվի՝ ' + e.name, en: 'A piece is empty and will not print: ' + e.name })
  if (!regions.length) findings.push({ code: 'NOTHING', severity: 'ERROR', hy: 'Տպելու բան չկա։', en: 'There is nothing to print.' })
  const hidden = [...original.front.objects, ...original.back.objects].filter((o) => o.hidden).length
  if (hidden) findings.push({ code: 'HIDDEN', severity: 'INFO', hy: 'Հաճախորդի թաքցրած տարրեր՝ ' + hidden + '։ Դրանք չեն տպվի։', en: 'Pieces the customer hid: ' + hidden + '. They are not printed.' })
  for (const side of ['FRONT', 'BACK'] as const) {
    if (plans.some((p) => p.side === side && !p.cut)) {
      findings.push({ code: 'NO_REGIONS', severity: 'WARNING', hy: 'Այս լուսանկարի վրա թևերը չափված չեն, ' + regionHy(side) + 'ի ամբողջ նկարը մեկ ֆայլ է։', en: 'The sleeves are not measured on this photograph, so all of the ' + side.toLowerCase() + ' is one file.' })
    }
  }

  // The same picture on both sleeves at different sizes is seldom meant.
  const sleeves = regions.filter((r) => r.region.endsWith('SLEEVE'))
  for (const a of sleeves.filter((r) => r.region === 'LEFT_SLEEVE')) for (const b of sleeves.filter((r) => r.region === 'RIGHT_SLEEVE' && r.side === a.side)) {
    for (const p of a.pieces) {
      const q = b.pieces.find((o) => p.assetId && o.assetId === p.assetId)
      if (q && (Math.abs(q.widthMm / p.widthMm - 1) > 0.02 || Math.abs(q.heightMm / p.heightMm - 1) > 0.02)) {
        findings.push({
          code: 'SLEEVES_DIFFER', severity: 'WARNING', hy: 'Նույն նկարը երկու թևերին տարբեր չափերի է։', en: 'The same picture has different sizes on the two sleeves.',
          actual: cm(p.widthMm) + ' × ' + cm(p.heightMm) + ' / ' + cm(q.widthMm) + ' × ' + cm(q.heightMm) + ' cm',
          fixHy: 'Հարցրու հաճախորդին՝ դիտմա՞մբ է այդպես։', fixEn: 'Ask the customer whether that is intended.',
        })
      }
    }
  }

  const seams = seamsOf(original)
  if (seams.some((s) => !s.sameScale || !s.sameTurn || Math.abs(s.heightDifferenceMm ?? 0) > 2)) {
    findings.push({ code: 'SEAM', severity: 'WARNING', hy: 'Մյուս կողմում շարունակվող մասը չի համընկնում սկզբնականին։', en: 'The part that carries on on the other side does not match the first one.' })
  }
  if (seams.length && (profile.method === 'DTF' || profile.method === 'DTG')) {
    findings.push({ code: 'FOLD', severity: 'WARNING', hy: 'Նկարը շարունակվում է կողքի կարից այն կողմ։ Պատրաստի շապիկի վրա կարի մոտ փոքր բացվածք կարող է մնալ։', en: 'The art carries on past a side seam. On a finished garment a small gap may stay at the seam.' })
  }

  // Confirming a garment says nothing of a size whose numbers were never filled in.
  const measured = isMeasured(profile.sizes[item.snapshot.size])
  const calibrated = profile.calibrated && !profile.demonstration && measured
  if (!calibrated) {
    findings.push({
      code: 'NOT_CALIBRATED', severity: 'WARNING',
      hy: profile.demonstration ? 'Հագուստի չափերը փորձնական են, ոչ իրական։' : profile.calibrated ? item.snapshot.size + ' չափսի իրական չափերը լրացված չեն։ Նկարի չափը ճիշտ է, բայց տեղը հագուստի վրա մոտավոր է։' : 'Հագուստի իրական չափերը դեռ հաստատված չեն։ Նկարի չափը ճիշտ է, բայց տեղը հագուստի վրա մոտավոր է։',
      en: profile.demonstration ? 'The garment measurements are for demonstration, not real.' : profile.calibrated ? 'The real measurements of size ' + item.snapshot.size + ' are not filled in. The size of the art is right; its place on the garment is approximate.' : 'The real measurements of this garment are not confirmed. The size of the art is right; its place on the garment is approximate.',
      fixHy: 'Լրացրու այս ապրանքի էջում՝ «Տպագրության չափեր» բաժնում։', fixEn: 'Fill them in on this product’s page, under Print measurements.',
    })
  }

  const all = [...findings, ...regions.flatMap((r) => r.findings)]
  const found = statusOf(all)
  // What was approved is what is found now: anything new asks for another look.
  const approval = item.production?.approval
  const approved = approval && found !== 'RED' && all.filter((f) => f.severity !== 'INFO').every((f) => approval.findings.includes(findingKey(f))) ? { at: approval.at, by: approval.by } : undefined
  return { status: approved ? 'GREEN' : found, found, approved, calibrated, profile, regions, findings, seams, plans }
}

export const findingKey = (f: Finding) => createHash('sha1').update([f.code, f.region, f.actual, f.expected].join('|')).digest('hex').slice(0, 12)
