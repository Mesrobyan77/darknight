import type { DesignObject } from './design'

/**
 * Work in the studio that is not yet in the cart, kept in the browser so that a reload, a
 * phone call or a closed tab does not lose it. One per garment, for a week.
 */
export interface Draft {
  objects: { FRONT: DesignObject[]; BACK: DesignObject[] }
  printConfiguration: { front: boolean; back: boolean }
  colorIndex: number
  quantity?: number
  premiumPrint?: boolean
  at: number
  /** A ready design nobody has changed yet: it can be opened again any time, so it is never set aside. */
  ready?: boolean
}

const WEEK = 7 * 24 * 60 * 60 * 1000
const key = (slug: string) => 'hagnem.draft.' + slug

const asideKey = (slug: string) => 'hagnem.aside.' + slug

/** What is still worth showing: young enough, and with something on it that can be drawn. */
function usable(draft: Draft | null): Draft | null {
  if (!draft) return null
  // A piece that can no longer be drawn must not come back unseen and be printed.
  for (const side of ['FRONT', 'BACK'] as const) draft.objects[side] = draft.objects[side].filter((o) => (o.type === 'image' ? o.src : o.type === 'svg' ? o.markup : true))
  return Date.now() - draft.at < WEEK && draft.objects.FRONT.length + draft.objects.BACK.length > 0 ? draft : null
}

export function readDraft(slug: string): Draft | null {
  try {
    return usable(JSON.parse(localStorage.getItem(key(slug)) ?? 'null') as Draft | null)
  } catch {
    return null
  }
}

/** Designs that had to make room for another one on the same garment, the latest last. */
function readAside(slug: string): Draft[] {
  try {
    return (JSON.parse(localStorage.getItem(asideKey(slug)) ?? '[]') as Draft[]).filter((draft) => usable(draft))
  } catch {
    return []
  }
}

function writeAside(slug: string, list: Draft[]) {
  // The browser gives little room: the oldest go first.
  for (let kept = list.slice(-3); ; kept = kept.slice(1)) {
    try {
      if (kept.length) localStorage.setItem(asideKey(slug), JSON.stringify(kept))
      else localStorage.removeItem(asideKey(slug))
      return
    } catch {
      if (!kept.length) return
    }
  }
}

export const hasAside = (slug: string) => readAside(slug).length > 0

/** Another design is about to take this one's place: it is kept beside it. */
export function setAside(slug: string) {
  const draft = readDraft(slug)
  if (draft && !draft.ready) writeAside(slug, [...readAside(slug), draft])
}

/** Changes places: the latest design set aside comes back and the one on the garment waits behind the others. */
export function bringBack(slug: string): Draft | null {
  const list = readAside(slug)
  const back = list.pop() ?? null
  const now = readDraft(slug)
  if (back) writeAside(slug, now && !now.ready ? [now, ...list] : list)
  return back
}

/** False when it could not be kept, so the page can still warn before it is left. */
export function writeDraft(slug: string, draft: Omit<Draft, 'at'>): boolean {
  try {
    if (draft.objects.FRONT.length + draft.objects.BACK.length === 0) localStorage.removeItem(key(slug))
    else localStorage.setItem(key(slug), JSON.stringify({ ...draft, at: Date.now() }))
    return true
  } catch {
    return false
  }
}

export function clearDraft(slug: string) {
  try {
    localStorage.removeItem(key(slug))
  } catch {
    // Nothing was kept.
  }
}
