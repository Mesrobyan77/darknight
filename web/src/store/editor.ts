import { homeSpot, moveArtwork, type HomeSpot } from '../lib/garments'
import { mirroredSpot, OPPOSITE, spotOn } from '../lib/place'
import { continuation, follow, isWrap, isWrapOf, whole, type Cut, type Way } from '../lib/wrap'
import { create } from 'zustand'
import {
  constrainToPrintArea,
  createId,
  defaultName,
  serializeObject,
  type DesignObject,
  type PlacedRegion,
} from '../lib/design'
import type { ColorGroup, GarmentSide, PrintAreaSpec, Product, SizeOption } from '../lib/types'

export type SideKey = 'FRONT' | 'BACK'

interface Snapshot {
  FRONT: DesignObject[]
  BACK: DesignObject[]
  printConfiguration: { front: boolean; back: boolean }
}

const HISTORY_LIMIT = 60

interface EditorState {
  /* ------------------------------- Product ------------------------------- */
  product: Product | null
  colorIndex: number
  sizeIndex: number
  /** False until the customer picks a size themselves: the default is only a placeholder. */
  sizeConfirmed: boolean
  quantity: number
  premiumPrint: boolean

  /* ------------------------------- Design -------------------------------- */
  designId: string | null
  designName: string
  side: SideKey
  objects: Record<SideKey, DesignObject[]>
  printConfiguration: { front: boolean; back: boolean }
  selectedId: string | null
  /** The picture whose proportions the customer unlocked. Choosing another one locks them again. */
  freed: string | null

  /* -------------------------------- View --------------------------------- */
  zoom: number
  dirty: boolean

  /* ------------------------------- History ------------------------------- */
  past: Snapshot[]
  future: Snapshot[]

  /* ------------------------------- Actions ------------------------------- */
  loadProduct: (product: Product, options?: { colorIndex?: number; sizeIndex?: number }) => void
  loadDesign: (input: {
    designId: string
    name: string
    front: DesignObject[]
    back: DesignObject[]
    printConfiguration: { front: boolean; back: boolean }
  }) => void
  reset: () => void

  setColorIndex: (index: number) => void
  setSizeIndex: (index: number) => void
  setQuantity: (quantity: number) => void
  setPremiumPrint: (value: boolean) => void
  setDesignName: (name: string) => void
  setDesignId: (id: string | null) => void
  setSide: (side: SideKey) => void
  setZoom: (zoom: number) => void
  select: (id: string | null) => void

  /** `free`: where another piece already lies on the spot, this one goes beside it. */
  addObject: (object: Omit<DesignObject, 'zIndex'> & { zIndex?: number }, options?: { free?: boolean }) => string
  /** Live update during a drag. Does not record history. */
  updateObject: (id: string, patch: Partial<DesignObject>) => void
  /** Records the current state as an undo step. Called when an interaction ends. */
  commit: () => void
  removeObject: (id: string) => void
  /** Carries artwork cut by the edge on over the fold, and shows that side. */
  startWrap: (id: string, cut: Cut, way: Way) => void
  stopWrap: (id: string) => void
  duplicateObject: (id: string) => void
  setFreed: (id: string | null) => void
  /** Lays a piece on a sleeve or a side at a size that fits there; null puts it back on the body. */
  placeOn: (id: string, region: PlacedRegion | null) => void
  /** The same piece on the other sleeve, mirrored, at the same size, changing together from then on. */
  onBothSleeves: (id: string) => void
  unpair: (id: string) => void
  reorderObject: (id: string, direction: 'up' | 'down' | 'front' | 'back') => void
  toggleLock: (id: string) => void
  toggleHidden: (id: string) => void
  renameObject: (id: string, name: string) => void
  centerObject: (id: string, axis: 'x' | 'y' | 'both') => void

  undo: () => void
  redo: () => void
  markClean: () => void

  /* ------------------------------ Selectors ------------------------------ */
  currentObjects: () => DesignObject[]
  selectedObject: () => DesignObject | null
  activeColor: () => ColorGroup | null
  activeSize: () => SizeOption | null
  printArea: (side?: SideKey) => PrintAreaSpec | null
  /** Sides the admin allows for this product AND that have a photograph for the colour. */
  allowedSides: () => SideKey[]
  mockupUrl: (side?: SideKey) => string | undefined
  canUndo: () => boolean
  canRedo: () => boolean
  /** Design payload in the shape the API expects. */
  toPayload: () => {
    productId: string
    variantId: string
    name: string
    canvas: {
      unit: 'PX'
      dpi: number
      front: { width: number; height: number; objects: DesignObject[] }
      back: { width: number; height: number; objects: DesignObject[] }
    }
    printConfiguration: { front: boolean; back: boolean }
  } | null
}

const EMPTY: Record<SideKey, DesignObject[]> = { FRONT: [], BACK: [] }

export const useEditorStore = create<EditorState>((set, get) => ({
  product: null,
  colorIndex: 0,
  sizeIndex: 0,
  sizeConfirmed: false,
  quantity: 1,
  premiumPrint: false,

  designId: null,
  designName: '',
  side: 'FRONT',
  freed: null,
  objects: { FRONT: [], BACK: [] },
  printConfiguration: { front: true, back: false },
  selectedId: null,

  zoom: 1,
  dirty: false,

  past: [],
  future: [],

  loadProduct: (product, options) => {
    // Changing the garment keeps the artwork: it moves to the same place on the new chest.
    const before = {} as Record<SideKey, HomeSpot | null>
    for (const side of ['FRONT', 'BACK'] as const) {
      const area = get().printArea(side)
      before[side] = area && homeSpot(area, get().mockupUrl(side))
    }
    const changed = get().product && get().product!.id !== product.id
    set({
      ...(changed ? { designId: null, past: [], future: [], selectedId: null, side: 'FRONT' as SideKey } : {}),
      product,
      colorIndex: options?.colorIndex ?? 0,
      // Default to the first size that is actually purchasable.
      sizeIndex: options?.sizeIndex ?? Math.max(0, product.colors[options?.colorIndex ?? 0]?.sizes.findIndex((s) => s.inStock) ?? 0),
      sizeConfirmed: options?.sizeIndex !== undefined,
      // A restored design keeps the name it was saved under.
      designName: get().designId ? get().designName : product.name + ' — custom',
    })
    if (!changed) return
    const objects = { ...get().objects }
    // Another garment folds elsewhere, so what carried over is asked about again.
    objects.FRONT = objects.FRONT.filter((o) => !isWrap(o.id))
    objects.BACK = objects.BACK.filter((o) => !isWrap(o.id))
    for (const side of ['FRONT', 'BACK'] as const) {
      const area = get().printArea(side)
      const from = before[side]
      if (from && area) objects[side] = moveArtwork(objects[side], from, homeSpot(area, get().mockupUrl(side)))
    }
    set({ objects, printConfiguration: printedSides(objects, get().printConfiguration) })
  },

  loadDesign: ({ designId, name, front, back, printConfiguration }) => {
    set({
      designId,
      designName: name,
      objects: { FRONT: front, BACK: back },
      printConfiguration,
      past: [],
      future: [],
      dirty: false,
      selectedId: null,
    })
  },

  reset: () =>
    set({
      product: null,
      sizeConfirmed: false,
      quantity: 1,
      premiumPrint: false,
      designId: null,
      designName: '',
      objects: { FRONT: [], BACK: [] },
      printConfiguration: { front: true, back: false },
      selectedId: null,
      past: [],
      future: [],
      dirty: false,
      side: 'FRONT',
      zoom: 1,
    }),

  setColorIndex: (index) => {
    const product = get().product
    if (!product) return
    const color = product.colors[index]
    if (!color) return
    // Keep the same size when switching colourway, if that size exists here.
    const currentSize = get().activeSize()?.size
    const sizeIndex = Math.max(0, color.sizes.findIndex((s) => s.size === currentSize))
    const allowed = (product.customization.sides as SideKey[]).filter((s) => color.mockups?.[s])
    const side = allowed.includes(get().side) ? get().side : (allowed[0] ?? 'FRONT')
    set({ colorIndex: index, sizeIndex, side })
  },

  setSizeIndex: (index) => set({ sizeIndex: index, sizeConfirmed: true }),
  setQuantity: (quantity) => set({ quantity: Math.min(99, Math.max(1, Math.round(quantity))) }),
  setPremiumPrint: (value) => set({ premiumPrint: value }),
  setDesignName: (name) => set({ designName: name, dirty: true }),
  setDesignId: (designId) => set({ designId }),
  setSide: (side) => set({ side, selectedId: null }),
  setZoom: (zoom) => set({ zoom: Math.min(4, Math.max(0.25, zoom)) }),
  select: (selectedId) => set(selectedId === get().selectedId ? { selectedId } : { selectedId, freed: null }),
  setFreed: (freed) => set({ freed }),

  addObject: (input, options) => {
    const { side, objects } = get()
    const list = objects[side]
    if (options?.free) input = freeSpot(input, list, get().printArea(side))
    const object = {
      ...input,
      id: input.id || createId(),
      zIndex: input.zIndex ?? (list.length ? Math.max(...list.map((o) => o.zIndex)) + 1 : 0),
    } as DesignObject
    object.name = object.name ?? defaultName(object)

    get().commit()
    const next = { ...objects, [side]: [...list, object] }
    set({
      objects: next,
      selectedId: object.id,
      dirty: true,
      // A side that receives artwork is marked for printing; the other one is not charged while it is empty.
      printConfiguration: printedSides(next, { ...get().printConfiguration, [side.toLowerCase()]: true }),
    })
    return object.id
  },

  updateObject: (id, patch) => {
    const { side: shown, objects } = get()
    // Work that takes a moment may end after the customer has turned the garment over.
    const side = objects[shown].some((o) => o.id === id) ? shown : shown === 'FRONT' ? 'BACK' : 'FRONT'
    const other = side === 'FRONT' ? 'BACK' : 'FRONT'
    const before = objects[side].find((o) => o.id === id)
    if (!before) return
    const area = get().printArea(side)
    const wanted = { ...before, ...patch } as DesignObject
    // Typed numbers, arrows and copies too: nothing leaves the garment unseen.
    const after = area ? constrainToPrintArea(wanted, area.widthPx, area.heightPx) : wanted
    set({
      objects: {
        [side]: objects[side].map((o) => (o.id === id ? after : before.pair && o.pair === before.pair ? (after.pair ? twin(before, after, o) : { ...o, pair: undefined }) : o)),
        // Its continuation on the other side moves and changes with it.
        [other]: objects[other].map((o) => (isWrapOf(o.id, id) ? follow(before, after, o) : o)),
      } as Record<SideKey, DesignObject[]>,
      dirty: true,
    })
  },

  commit: () => {
    const { objects, printConfiguration, past } = get()
    // Nothing has changed since the last step, so there is nothing to go back to.
    if (past.length > 0 && lastCommit[0] === objects && lastCommit[1] === printConfiguration) return
    lastCommit = [objects, printConfiguration]
    const snapshot: Snapshot = {
      FRONT: objects.FRONT.map(kept),
      BACK: objects.BACK.map(kept),
      printConfiguration: { ...printConfiguration },
    }
    set({ past: [...past, snapshot].slice(-HISTORY_LIMIT), future: [] })
  },

  removeObject: (id) => {
    const { side, objects, selectedId } = get()
    get().commit()
    const other = side === 'FRONT' ? 'BACK' : 'FRONT'
    const next = {
      [side]: objects[side].filter((o) => o.id !== id),
      [other]: objects[other].filter((o) => !isWrapOf(o.id, id)),
    } as Record<SideKey, DesignObject[]>
    set({
      objects: next,
      printConfiguration: printedSides(next, get().printConfiguration),
      selectedId: selectedId === id ? null : selectedId,
      dirty: true,
    })
  },

  startWrap: (id, cut, way) => {
    const { objects, printConfiguration } = get()
    // Asked from either side: the piece itself may lie on the one not in view.
    const side = objects.FRONT.some((o) => o.id === id) ? 'FRONT' : 'BACK'
    const other = side === 'FRONT' ? 'BACK' : 'FRONT'
    const object = objects[side].find((o) => o.id === id)
    const [from, to] = [get().printArea(side), get().printArea(other)]
    if (!object || !from || !to) return

    get().commit()
    const rest = objects[other].filter((o) => !isWrapOf(o.id, id))
    const next = Math.max(-1, ...rest.map((o) => o.zIndex)) + 1
    const pieces =
      way === 'edge'
        ? cut.folds.map((fold) => continuation(object, fold, from, to))
        : [whole(object, way, cut.across, from, to, get().mockupUrl(other))]
    const wraps = pieces.map((piece, i) => ({ ...piece, zIndex: next + i }))
    set({
      objects: { ...objects, [other]: [...rest, ...wraps] } as Record<SideKey, DesignObject[]>,
      printConfiguration: { ...printConfiguration, [other.toLowerCase()]: true },
      side: other,
      selectedId: null,
      dirty: true,
    })
  },

  stopWrap: (id) => {
    const { side, objects, printConfiguration } = get()
    const other = side === 'FRONT' ? 'BACK' : 'FRONT'
    get().commit()
    const next = { ...objects, [other]: objects[other].filter((o) => !isWrapOf(o.id, id)) }
    set({ objects: next, printConfiguration: printedSides(next, printConfiguration), dirty: true })
  },

  duplicateObject: (id) => {
    const { side, objects } = get()
    const source = objects[side].find((o) => o.id === id)
    if (!source) return

    get().commit()
    const copy = {
      ...source,
      id: createId(),
      pair: undefined,
      // Offset so the duplicate is visibly a separate object.
      x: source.x + 60,
      y: source.y + 60,
      zIndex: Math.max(...objects[side].map((o) => o.zIndex)) + 1,
      name: nextName(source.name ?? defaultName(source), objects[side].map((o) => o.name ?? '')),
    } as DesignObject

    set({ objects: { ...objects, [side]: [...objects[side], copy] }, selectedId: copy.id, dirty: true })
  },

  placeOn: (id, region) => {
    const area = get().printArea()
    const url = get().mockupUrl()
    const object = get().currentObjects().find((o) => o.id === id)
    if (!object || !area) return
    get().commit()
    if (!region) {
      const home = homeSpot(area, url)
      get().updateObject(id, { region: undefined, pair: undefined, rotation: 0, x: home.cx - (object.width * object.scaleX) / 2, y: home.cy - (object.height * object.scaleY) / 2 })
      return
    }
    const spot = spotOn(object, region, area, url)
    if (spot) get().updateObject(id, { ...spot, region, pair: undefined } as Partial<DesignObject>)
  },

  onBothSleeves: (id) => {
    const { side, objects } = get()
    const area = get().printArea()
    const object = objects[side].find((o) => o.id === id)
    if (!object?.region || !area || object.pair) return
    const spot = mirroredSpot(object, area, get().mockupUrl())
    if (!spot) return
    get().commit()
    const pair = createId()
    const copy = {
      ...object, ...spot, id: createId(), pair, region: OPPOSITE[object.region],
      // Pictures face each other across the shirt; words must stay readable.
      flipX: object.type === 'text' ? object.flipX : !object.flipX,
      zIndex: Math.max(...objects[side].map((o) => o.zIndex)) + 1,
    } as DesignObject
    set({ objects: { ...objects, [side]: [...objects[side].map((o) => (o.id === id ? { ...o, pair } : o)), copy] }, dirty: true })
  },

  unpair: (id) => {
    get().commit()
    get().updateObject(id, { pair: undefined })
  },

  reorderObject: (id, direction) => {
    const { side, objects } = get()
    const sorted = [...objects[side]].sort((a, b) => a.zIndex - b.zIndex)
    const index = sorted.findIndex((o) => o.id === id)
    if (index === -1) return

    let target = index
    if (direction === 'up') target = Math.min(sorted.length - 1, index + 1)
    if (direction === 'down') target = Math.max(0, index - 1)
    if (direction === 'front') target = sorted.length - 1
    if (direction === 'back') target = 0
    if (target === index) return

    get().commit()
    const [moved] = sorted.splice(index, 1)
    sorted.splice(target, 0, moved)
    // Renumber so z-index always matches list order with no gaps.
    const renumbered = sorted.map((o, i) => ({ ...o, zIndex: i }))
    set({ objects: { ...objects, [side]: renumbered }, dirty: true })
  },

  toggleLock: (id) => {
    get().commit()
    const object = get().currentObjects().find((o) => o.id === id)
    get().updateObject(id, { locked: !object?.locked })
  },

  toggleHidden: (id) => {
    get().commit()
    const object = get().currentObjects().find((o) => o.id === id)
    get().updateObject(id, { hidden: !object?.hidden })
  },

  renameObject: (id, name) => {
    get().commit()
    get().updateObject(id, { name: name.slice(0, 60) })
  },

  centerObject: (id, axis) => {
    const area = get().printArea()
    const object = get().currentObjects().find((o) => o.id === id)
    if (!area || !object) return

    get().commit()
    const width = object.width * object.scaleX
    const height = object.height * object.scaleY
    const patch: Partial<DesignObject> = {}
    const home = homeSpot(area, get().mockupUrl())
    if (axis === 'x' || axis === 'both') patch.x = home.cx - width / 2
    if (axis === 'y' || axis === 'both') patch.y = home.cy - height / 2
    get().updateObject(id, patch)
  },

  undo: () => {
    const { past, future, objects, printConfiguration } = get()
    if (past.length === 0) return

    const previous = past[past.length - 1]
    const current: Snapshot = {
      FRONT: objects.FRONT.map(kept),
      BACK: objects.BACK.map(kept),
      printConfiguration: { ...printConfiguration },
    }

    set({
      past: past.slice(0, -1),
      future: [current, ...future].slice(0, HISTORY_LIMIT),
      objects: { FRONT: previous.FRONT, BACK: previous.BACK },
      printConfiguration: previous.printConfiguration,
      selectedId: null,
      dirty: true,
    })
  },

  redo: () => {
    const { past, future, objects, printConfiguration } = get()
    if (future.length === 0) return

    const next = future[0]
    const current: Snapshot = {
      FRONT: objects.FRONT.map(kept),
      BACK: objects.BACK.map(kept),
      printConfiguration: { ...printConfiguration },
    }

    set({
      past: [...past, current].slice(-HISTORY_LIMIT),
      future: future.slice(1),
      objects: { FRONT: next.FRONT, BACK: next.BACK },
      printConfiguration: next.printConfiguration,
      selectedId: null,
      dirty: true,
    })
  },

  markClean: () => set({ dirty: false }),

  currentObjects: () => get().objects[get().side],

  selectedObject: () => {
    const { selectedId } = get()
    return selectedId ? (get().currentObjects().find((o) => o.id === selectedId) ?? null) : null
  },

  activeColor: () => get().product?.colors[get().colorIndex] ?? null,

  activeSize: () => {
    const color = get().activeColor()
    return color?.sizes[get().sizeIndex] ?? color?.sizes[0] ?? null
  },

  printArea: (side) => {
    const product = get().product
    const key = (side ?? get().side) as GarmentSide
    const base = product?.customization.printAreas[key]
    if (!base) return null
    const placement = get().activeColor()?.placements?.[key]
    if (!placement) return base
    // Cached so the selector hands React the same object until something really changes.
    const hit = areaCache.get(base)
    if (hit && hit.placement === placement) return hit.area
    const area = { ...base, placement }
    areaCache.set(base, { placement, area })
    return area
  },

  allowedSides: () => {
    const product = get().product
    const color = get().activeColor()
    if (!product || !color) return []
    const sides = product.customization.sides as SideKey[]
    return sides.filter((s) => Boolean(color.mockups?.[s]))
  },

  mockupUrl: (side) => {
    const color = get().activeColor()
    const key = (side ?? get().side) as GarmentSide
    return color?.mockups?.[key]
  },

  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  toPayload: () => {
    const { product, objects, printConfiguration, designName } = get()
    const variant = get().activeSize()
    const front = get().printArea('FRONT')
    const back = get().printArea('BACK')
    if (!product || !variant || !front || !back) return null

    return {
      productId: product.id,
      variantId: variant.variantId,
      name: designName || product.name,
      canvas: {
        unit: 'PX',
        dpi: product.customization.dpi,
        front: { width: front.widthPx, height: front.heightPx, objects: objects.FRONT.map(serializeObject) },
        back: { width: back.widthPx, height: back.heightPx, objects: objects.BACK.map(serializeObject) },
      },
      printConfiguration,
    }
  },
}))

/** For the history: whole, with the picture's address and the drawing's markup. Without them a piece brought back
 *  by «undo» stayed in the order but could no longer be drawn, on the shirt, in 3D or after a reload. */
const kept = (object: DesignObject): DesignObject => ({ ...object })

/** The other sleeve does what this one does, as in a mirror, and stays exactly the same size. */
function twin(before: DesignObject, after: DesignObject, other: DesignObject): DesignObject {
  const middle = (o: DesignObject) => ({ x: o.x + (o.width * o.scaleX) / 2, y: o.y + (o.height * o.scaleY) / 2 })
  const [a, b, o] = [middle(before), middle(after), middle(other)]
  return {
    ...after,
    id: other.id,
    name: other.name,
    zIndex: other.zIndex,
    region: other.region,
    locked: other.locked,
    x: o.x - (b.x - a.x) - (after.width * after.scaleX) / 2,
    y: o.y + (b.y - a.y) - (after.height * after.scaleY) / 2,
    rotation: other.rotation - (after.rotation - before.rotation),
    flipX: Boolean(after.flipX) !== (Boolean(other.flipX) !== Boolean(before.flipX)),
  } as DesignObject
}

/** A side left empty is not printed, so it is not charged either. With nothing at all, the price of a front print is shown. */
function printedSides(objects: Record<SideKey, DesignObject[]>, now: { front: boolean; back: boolean }) {
  if (objects.FRONT.length + objects.BACK.length === 0) return { front: true, back: false }
  return { front: now.front && objects.FRONT.length > 0, back: now.back && objects.BACK.length > 0 }
}

/** What the newest step in the history was taken of. */
let lastCommit: unknown[] = []

/** "Cat", "Cat 2", "Cat 3": no word that would need translating. */
function nextName(name: string, taken: string[]): string {
  const base = name.replace(/ \d+$/, '')
  let n = 2
  while (taken.includes(base + ' ' + n)) n++
  return base + ' ' + n
}

/** A new piece goes below what already lies on its spot, or a little aside where there is no room left. */
function freeSpot<T extends Partial<DesignObject>>(input: T, list: DesignObject[], area: PrintAreaSpec | null): T {
  if (!area) return input
  const size = { w: (input.width ?? 0) * (input.scaleX ?? 1), h: (input.height ?? 0) * (input.scaleY ?? 1) }
  const near = 0.02 * area.widthPx
  let [x, y] = [input.x ?? 0, input.y ?? 0]
  const taken = list.filter((o) => !o.hidden).map((o) => {
    const [w, h, turn] = [o.width * o.scaleX, o.height * o.scaleY, ((o.rotation ?? 0) * Math.PI) / 180]
    const [wide, high] = [Math.abs(w * Math.cos(turn)) + Math.abs(h * Math.sin(turn)), Math.abs(w * Math.sin(turn)) + Math.abs(h * Math.cos(turn))]
    return { left: o.x + w / 2 - wide / 2, right: o.x + w / 2 + wide / 2, top: o.y + h / 2 - high / 2, bottom: o.y + h / 2 + high / 2 }
  })
  const covers = (top: number) => taken.some((o) => o.left < x + size.w && o.right > x && o.top < top + size.h && o.bottom > top)
  if (!covers(y)) return input
  // The first free place under what is there, as long as it is still on the chest or the belly.
  const below = taken.map((o) => o.bottom + near / 2).filter((top) => top > y && top + size.h < area.heightPx * 0.8 && !covers(top)).sort((a, b) => a - b)[0]
  if (below !== undefined) return { ...input, y: below }
  // No room, as over a picture that fills the shirt: on top of it, but never exactly over another piece.
  for (let tries = 0; tries < 20; tries++) {
    if (!taken.some((o) => Math.abs((o.left + o.right) / 2 - x - size.w / 2) < near && Math.abs((o.top + o.bottom) / 2 - y - size.h / 2) < near)) break
    ;[x, y] = [x + near * 1.5, y + near * 1.5]
  }
  return { ...input, x, y }
}

const areaCache = new WeakMap<object, { placement: object; area: PrintAreaSpec }>()

export { EMPTY }
