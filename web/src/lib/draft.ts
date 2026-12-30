import type { DesignObject } from './design'

/**
 * Work in the studio that is not yet in the cart, kept in the browser so that a reload, a
 * phone call or a closed tab does not lose it. One per garment, for a week.
 */
export interface Draft {
  objects: { FRONT: DesignObject[]; BACK: DesignObject[] }
  printConfiguration: { front: boolean; back: boolean }
  colorIndex: number
  at: number
}

const WEEK = 7 * 24 * 60 * 60 * 1000
const key = (slug: string) => 'hagnem.draft.' + slug

export function readDraft(slug: string): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key(slug)) ?? 'null') as Draft | null
    // A piece that can no longer be drawn must not come back unseen and be printed.
    if (draft) for (const side of ['FRONT', 'BACK'] as const) draft.objects[side] = draft.objects[side].filter((o) => (o.type === 'image' ? o.src : o.type === 'svg' ? o.markup : true))
    return draft && Date.now() - draft.at < WEEK && draft.objects.FRONT.length + draft.objects.BACK.length > 0 ? draft : null
  } catch {
    return null
  }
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
