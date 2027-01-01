import { DRAWINGS } from './drawings'

/** Original vector drawings on a 100-unit grid, filled with one ink so they print cleanly. */

const n = (v: number) => Math.round(v * 100) / 100

function ellipse(cx: number, cy: number, rx: number, ry = rx): string {
  const kx = rx * 0.5523
  const ky = ry * 0.5523
  return (
    `M${n(cx - rx)} ${n(cy)} C${n(cx - rx)} ${n(cy - ky)} ${n(cx - kx)} ${n(cy - ry)} ${n(cx)} ${n(cy - ry)} ` +
    `C${n(cx + kx)} ${n(cy - ry)} ${n(cx + rx)} ${n(cy - ky)} ${n(cx + rx)} ${n(cy)} ` +
    `C${n(cx + rx)} ${n(cy + ky)} ${n(cx + kx)} ${n(cy + ry)} ${n(cx)} ${n(cy + ry)} ` +
    `C${n(cx - kx)} ${n(cy + ry)} ${n(cx - rx)} ${n(cy + ky)} ${n(cx - rx)} ${n(cy)} Z`
  )
}

const polar = (r: number, degrees: number, c = 50) => {
  const a = ((degrees - 90) * Math.PI) / 180
  return n(c + r * Math.cos(a)) + ' ' + n(c + r * Math.sin(a))
}

const star = 'M' + Array.from({ length: 10 }, (_, i) => polar(i % 2 ? 20 : 50, i * 36)).join(' L') + ' Z'
const sun =
  ellipse(50, 50, 24) +
  Array.from({ length: 12 }, (_, i) => ` M${polar(31, i * 30 - 6)} L${polar(50, i * 30)} L${polar(31, i * 30 + 6)} Z`).join('')
const flower =
  Array.from({ length: 6 }, (_, i) => {
    const [x, y] = polar(27, i * 60).split(' ').map(Number)
    return ellipse(x, y, 14.5)
  }).join(' ')

export interface Art {
  id: string
  hy: string
  en: string
  d: string
}

export const ART: Art[] = [
  { id: 'heart', hy: 'Սիրտ', en: 'Heart', d: 'M50 90 C20 66 5 48 5 30 C5 14 17 5 29 5 C39 5 46 11 50 19 C54 11 61 5 71 5 C83 5 95 14 95 30 C95 48 80 66 50 90 Z' },
  { id: 'star', hy: 'Աստղ', en: 'Star', d: star },
  { id: 'crown', hy: 'Թագ', en: 'Crown', d: 'M6 76 L0 20 L27 47 L50 6 L73 47 L100 20 L94 76 Z M6 83 H94 V95 H6 Z' },
  { id: 'bolt', hy: 'Կայծակ', en: 'Bolt', d: 'M58 0 L14 56 H44 L34 100 L86 38 H54 Z' },
  { id: 'mountain', hy: 'Սար', en: 'Mountain', d: 'M0 78 L16 50 L24 57 L42 25 L52 15 L62 26 L72 45 L80 37 L100 78 Z M0 84 H100 V89 H0 Z' },
  {
    id: 'pomegranate',
    hy: 'Նուռ',
    en: 'Pomegranate',
    d: 'M50 24 C76 20 94 38 92 62 C90 84 72 98 50 98 C28 98 10 84 8 62 C6 38 24 20 50 24 Z M36 20 L28 0 L41 8 L50 0 L59 8 L72 0 L64 20 C55 17 45 17 36 20 Z',
  },
  { id: 'sun', hy: 'Արև', en: 'Sun', d: sun },
  { id: 'moon', hy: 'Լուսին', en: 'Moon', d: 'M70 8 C40 4 10 26 10 56 C10 82 32 98 56 96 C70 95 82 88 90 76 C66 82 44 68 42 44 C41 30 52 14 70 8 Z' },
  { id: 'flame', hy: 'Կրակ', en: 'Flame', d: 'M52 0 C58 24 84 36 84 64 C84 84 69 100 50 100 C31 100 16 84 16 64 C16 50 24 42 32 30 C34 40 38 44 42 46 C40 28 42 12 52 0 Z' },
  { id: 'paw', hy: 'Թաթիկ', en: 'Paw', d: ellipse(14, 44, 11, 15) + ' ' + ellipse(37, 20, 12, 17) + ' ' + ellipse(63, 20, 12, 17) + ' ' + ellipse(86, 44, 11, 15) + ' M50 46 C66 46 82 66 80 82 C78 97 62 92 50 92 C38 92 22 97 20 82 C18 66 34 46 50 46 Z' },
  { id: 'flower', hy: 'Ծաղիկ', en: 'Flower', d: flower },
  { id: 'note', hy: 'Նոտա', en: 'Music note', d: 'M34 12 L90 0 V74 C90 86 78 93 68 91 C58 89 55 79 62 71 C67 65 75 64 81 66 V26 L43 34 V86 C43 98 31 104 21 102 C11 100 8 90 15 82 C20 76 28 75 34 77 Z' },
  { id: 'cup', hy: 'Սուրճ', en: 'Coffee', d: 'M10 34 H76 V42 H84 C94 42 100 49 100 58 C100 68 93 75 82 75 H73 C69 87 60 93 50 93 H36 C20 93 10 80 10 62 Z M77 51 V66 H82 C87 66 91 63 91 58 C91 54 88 51 84 51 Z M28 26 C22 18 34 14 28 4 H35 C41 14 29 18 35 26 Z M50 26 C44 18 56 14 50 4 H57 C63 14 51 18 57 26 Z' },
  { id: 'nur', hy: 'Նուռ՝ հատիկներով', en: 'Pomegranate seeds', d: DRAWINGS.nur },
  { id: 'ararat', hy: 'Արարատ', en: 'Ararat', d: DRAWINGS.ararat },
  { id: 'ornament', hy: 'Զարդանախշ', en: 'Ornament', d: DRAWINGS.ornament },
  { id: 'cat', hy: 'Կատու', en: 'Cat', d: DRAWINGS.cat },
  { id: 'diamond', hy: 'Ադամանդ', en: 'Diamond', d: 'M20 10 H80 L100 38 L50 95 L0 38 Z' },
]

export type Part =
  | { text: string; /** Share of the chest width the line fills. */ fit: number; max?: number; y: number; font?: string }
  | { art: string; width: number; x?: number; y: number }
  /** A coloured picture the site ships with; it is uploaded as the customer's own when picked. */
  | { image: string; width: number; x?: number; y: number }

export interface Template {
  id: string
  hy: string
  en: string
  /** Switched off under Admin → Content. */
  show?: boolean
  /** Made for the back: opened from a card, it lies there. */
  side?: 'FRONT' | 'BACK'
  parts: Part[]
}

/** Ready layouts. Every word stays editable: tap it on the garment and type your own. */
export const TEMPLATES: Template[] = [
  { id: 'nran-front', hy: 'Նռան ճյուղ (դիմաց)', en: 'Pomegranate branch (front)', parts: [{ image: '/photos/designs/nran-front.png', width: 2.92, y: 0.52 }] },
  { id: 'nran-back', hy: 'Նռան ճյուղ (հետև)', en: 'Pomegranate branch (back)', side: 'BACK', parts: [{ image: '/photos/designs/nran-back.png', width: 2.92, y: 0.52 }] },
  { id: 'ararat', hy: 'Արարատ', en: 'Ararat', parts: [{ art: 'ararat', width: 0.85, y: -0.12 }, { text: 'ԱՐԱՐԱՏ', fit: 0.85, y: 0.36 }] },
  { id: 'cat', hy: 'Կատու', en: 'Cat', parts: [{ art: 'cat', width: 0.7, y: -0.12 }, { text: 'ՉԵՄ ՈՒԶՈՒՄ', fit: 0.85, y: 0.42 }] },
  { id: 'nur', hy: 'Նուռ', en: 'Pomegranate', parts: [{ art: 'nur', width: 0.75, y: 0 }] },
  { id: 'ornament', hy: 'Զարդանախշ', en: 'Ornament', parts: [{ art: 'ornament', width: 0.85, y: 0 }] },
  { id: 'jersey', hy: 'Անուն և համար', en: 'Name and number', parts: [{ text: 'ԱՐԱՄ', fit: 0.7, max: 0.2, y: -0.52 }, { text: '10', fit: 0.85, max: 0.8, y: 0.1, font: 'Anton' }] },
  { id: 'birthday', hy: 'Ծննդյան օր', en: 'Birthday', parts: [{ art: 'crown', width: 0.3, y: -0.4 }, { text: 'ԾՆՈՒՆԴԴ', fit: 0.9, y: -0.12 }, { text: 'ՇՆՈՐՀԱՎՈՐ', fit: 0.9, y: 0.08 }] },
  { id: 'dad', hy: 'Լավագույն պապան', en: 'Best dad', parts: [{ text: 'ԼԱՎԱԳՈՒՅՆ', fit: 0.85, y: -0.22 }, { text: 'ՊԱՊԱՆ', fit: 0.85, y: 0.02 }, { art: 'star', width: 0.14, y: 0.27 }] },
  { id: 'mum', hy: 'Լավագույն մաման', en: 'Best mum', parts: [{ text: 'ԼԱՎԱԳՈՒՅՆ', fit: 0.85, y: -0.22 }, { text: 'ՄԱՄԱՆ', fit: 0.85, y: 0.02 }, { art: 'heart', width: 0.15, y: 0.27 }] },
  { id: 'grandma', hy: 'Լավագույն տատիկը', en: 'Best grandma', parts: [{ text: 'ԼԱՎԱԳՈՒՅՆ', fit: 0.85, y: -0.22 }, { text: 'ՏԱՏԻԿԸ', fit: 0.85, y: 0.02 }, { art: 'heart', width: 0.15, y: 0.27 }] },
  { id: 'grandpa', hy: 'Լավագույն պապիկը', en: 'Best grandpa', parts: [{ text: 'ԼԱՎԱԳՈՒՅՆ', fit: 0.85, y: -0.22 }, { text: 'ՊԱՊԻԿԸ', fit: 0.85, y: 0.02 }, { art: 'star', width: 0.14, y: 0.27 }] },
  { id: 'armenia', hy: 'Հայաստան', en: 'Armenia', parts: [{ art: 'mountain', width: 0.75, y: -0.2 }, { text: 'ՀԱՅԱՍՏԱՆ', fit: 0.9, y: 0.22 }] },
  { id: 'team', hy: 'Մեր թիմը', en: 'Our team', parts: [{ art: 'bolt', width: 0.18, y: -0.35 }, { text: 'ՄԵՐ ԹԻՄԸ', fit: 0.9, y: -0.05 }, { text: '2027', fit: 0.5, max: 0.2, y: 0.18, font: 'Anton' }] },
  { id: 'coffee', hy: 'Նախ սուրճ', en: 'Coffee first', parts: [{ art: 'cup', width: 0.36, y: -0.25 }, { text: 'ՆԱԽ՝ ՍՈՒՐՃ', fit: 0.85, y: 0.14 }] },
  { id: 'couple', hy: 'Զույգի համար', en: 'For couples', parts: [{ text: 'ԱՆԻ', fit: 0.55, max: 0.24, y: -0.3 }, { art: 'heart', width: 0.18, y: -0.04 }, { text: 'ԴԱՎԻԹ', fit: 0.75, max: 0.24, y: 0.22 }] },
]

/** A template made of one drawing and one word, as built on the home page. */
export function tryOnTemplate(art: string, text: string): Template {
  const parts: Part[] = []
  if (ART.some((a) => a.id === art)) parts.push({ art, width: 0.62, y: text ? -0.2 : 0 })
  if (text) parts.push({ text, fit: 0.95, max: 0.24, y: art ? 0.3 : 0 })
  return { id: 'try-on', hy: '', en: '', parts }
}
