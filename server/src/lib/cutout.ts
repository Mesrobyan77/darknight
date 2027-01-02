import { setImmediate as others } from 'node:timers/promises'
import sharp from 'sharp'
import { AppError } from './errors.js'
import { openPicture } from './image.js'

/** An ordinary phone photo keeps its pixels; anything larger would not fit in memory unpacked. */
const CUT_PIXELS = 12_200_000
/** How far a colour may stray from the background (0 to 441) and still be taken for it: paper, JPEG noise. */
const NEAR = 32
/** The part of the picture's rim that must be of one colour before it is called a plain background. */
const PLAIN = 0.6

const notPlain = () => new AppError(422, 'BACKGROUND_NOT_PLAIN', 'The background of this picture is not one plain colour, so it cannot be removed cleanly.')

/**
 * Takes away a plain background: everything of its colour that can be reached from the rim, and with
 * `inside` also what is closed in, as in the letter O. It looks at colour only and does not know a
 * person from a wall, so a picture without a plain rim is refused instead of being spoiled.
 */
export async function cutBackground(buffer: Buffer, inside: boolean): Promise<Buffer> {
  const meta = await openPicture(buffer).metadata()
  const shrink = Math.min(1, Math.sqrt(CUT_PIXELS / ((meta.width ?? 1) * (meta.height ?? 1))))
  const image = openPicture(buffer).toColourspace('srgb').ensureAlpha()
  if (shrink < 1) image.resize(Math.floor(meta.width! * shrink))
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info

  const back = rimColour(data, w, h)
  const limit = NEAR * NEAR
  const away = (p: number) => {
    const i = p * 4
    if (data[i + 3] < 16) return 0
    return (data[i] - back[0]) ** 2 + (data[i + 1] - back[1]) ** 2 + (data[i + 2] - back[2]) ** 2
  }

  const gone = new Uint8Array(w * h)
  if (inside) for (let p = 0; p < gone.length; p++) gone[p] = away(p) <= limit ? 1 : 0
  else spread(gone, w, h, (p) => away(p) <= limit)

  await others()
  sweep(gone, w, h, away)
  await others()

  let count = 0
  for (let p = 0; p < gone.length; p++) count += gone[p]
  if (count < gone.length * 0.01 || count > gone.length * 0.995) throw notPlain()
  await soften(data, gone, w, h, back, away)
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 6 }).toBuffer()
}

/** The colour most of the rim shares. */
function rimColour(data: Buffer, w: number, h: number): [number, number, number] {
  const rim: number[] = []
  for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x)
  for (let y = 1; y < h - 1; y++) rim.push(y * w, y * w + w - 1)
  const seen = rim.filter((p) => data[p * 4 + 3] >= 16)
  if (seen.length < rim.length / 2) throw new AppError(422, 'NO_BACKGROUND', 'This picture has no background to remove.')

  const counts = new Map<number, number>()
  for (const p of seen) {
    const key = ((data[p * 4] >> 4) << 8) | ((data[p * 4 + 1] >> 4) << 4) | (data[p * 4 + 2] >> 4)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const [top] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))
  let colour: [number, number, number] = [((top >> 8) & 15) * 16 + 8, ((top >> 4) & 15) * 16 + 8, (top & 15) * 16 + 8]
  let near: number[] = []
  // The first guess is the middle of a coarse step; the second pass is the true average.
  for (let pass = 0; pass < 2; pass++) {
    near = seen.filter((p) => (data[p * 4] - colour[0]) ** 2 + (data[p * 4 + 1] - colour[1]) ** 2 + (data[p * 4 + 2] - colour[2]) ** 2 <= NEAR * NEAR)
    if (!near.length) throw notPlain()
    colour = [0, 1, 2].map((c) => near.reduce((sum, p) => sum + data[p * 4 + c], 0) / near.length) as typeof colour
  }
  if (near.length < rim.length * PLAIN) throw notPlain()
  return colour
}

/** Marks everything `fits` that touches the rim, a row at a time so that little has to be remembered. */
function spread(gone: Uint8Array, w: number, h: number, fits: (p: number) => boolean) {
  const todo: number[] = []
  const start = (p: number) => {
    if (!gone[p] && fits(p)) todo.push(p)
  }
  for (let x = 0; x < w; x++) (start(x), start((h - 1) * w + x))
  for (let y = 0; y < h; y++) (start(y * w), start(y * w + w - 1))
  while (todo.length) {
    const p = todo.pop()!
    if (gone[p]) continue
    const row = Math.floor(p / w) * w
    let from = p
    let to = p
    while (from > row && !gone[from - 1] && fits(from - 1)) from--
    while (to < row + w - 1 && !gone[to + 1] && fits(to + 1)) to++
    gone.fill(1, from, to + 1)
    for (const next of [row - w, row + w]) {
      if (next < 0 || next >= w * h) continue
      let open = false
      for (let q = next + from - row; q <= next + to - row; q++) {
        const free = !gone[q] && fits(q)
        if (free && !open) todo.push(q)
        open = free
      }
    }
  }
}

/** Specks of a grainy background stay behind: small, and barely different from it. A dot of ink is small too, but far from it. */
function sweep(gone: Uint8Array, w: number, h: number, away: (p: number) => number) {
  const small = Math.max(12, w * h * 0.0002)
  const faint = (NEAR * 2.5) ** 2
  const seen = new Uint8Array(gone)
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue
    const piece = [start]
    seen[start] = 1
    let strong = false
    // The whole piece has to be walked so that it is not met again, but only a small one is remembered.
    const todo = [start]
    while (todo.length) {
      const p = todo.pop()!
      if (!strong && away(p) > faint) strong = true
      const x = p % w
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q < 0 || q >= seen.length || seen[q]) continue
        seen[q] = 1
        todo.push(q)
        if (piece.length <= small) piece.push(q)
      }
    }
    if (!strong && piece.length <= small) for (const p of piece) gone[p] = 1
  }
}

/**
 * The outline of the subject is a mixture of it and the background. Left as it is, it prints as a pale
 * rim on dark cloth: each such point gets the share of the subject it holds, and its own colour back.
 */
async function soften(data: Buffer, gone: Uint8Array, w: number, h: number, back: [number, number, number], away: (p: number) => number): Promise<void> {
  const changes: Array<[number, number, number, number, number]> = []
  for (let y = 0; y < h; y++) {
    // A large picture takes a while: other customers are answered in between.
    if (y % 256 === 0) await others()
    for (let x = 0; x < w; x++) {
      const p = y * w + x
      if (gone[p] || !(gone[p - 1] || gone[p + 1] || gone[p - 2] || gone[p + 2] || gone[p - w] || gone[p + w] || gone[p - 2 * w] || gone[p + 2 * w])) continue
      let edge = false
      let best = p
      let far = away(p)
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue
          const q = p + dy * w + dx
          if (gone[q]) edge = true
          else if (away(q) > far) (far = away(q)), (best = q)
        }
      }
      if (!edge || best === p) continue
      const i = p * 4
      const own = [0, 1, 2].map((c) => data[best * 4 + c] - back[c])
      const mixed = [0, 1, 2].map((c) => data[i + c] - back[c])
      const share = Math.min(1, Math.max(0, (own[0] * mixed[0] + own[1] * mixed[1] + own[2] * mixed[2]) / far))
      if (share > 0.97) continue
      const colour = [0, 1, 2].map((c) => (share < 0.05 ? 0 : Math.min(255, Math.max(0, Math.round(back[c] + mixed[c] / share)))))
      changes.push([i, colour[0], colour[1], colour[2], share < 0.05 ? 0 : Math.round(data[i + 3] * share)])
    }
  }
  for (const [i, r, g, b, a] of changes) (data[i] = r), (data[i + 1] = g), (data[i + 2] = b), (data[i + 3] = a)
  for (let p = 0; p < gone.length; p++) if (gone[p]) data.fill(0, p * 4, p * 4 + 4)
}
