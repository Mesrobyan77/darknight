/** Bounding box of SVG path data written with absolute M, L, H, V, C, Q and Z commands. */
export function pathBounds(d: string): { x: number; y: number; width: number; height: number } {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  let x = 0
  let y = 0
  const add = (px: number, py: number) => {
    x0 = Math.min(x0, px)
    y0 = Math.min(y0, py)
    x1 = Math.max(x1, px)
    y1 = Math.max(y1, py)
  }
  const to = (px: number, py: number) => {
    x = px
    y = py
    add(x, y)
  }

  for (const [, command, rest] of d.matchAll(/([MLHVCQZ])([^MLHVCQZ]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number)
    if (command === 'H') n.forEach((v) => to(v, y))
    else if (command === 'V') n.forEach((v) => to(x, v))
    else if (command === 'M' || command === 'L') for (let i = 0; i + 1 < n.length; i += 2) to(n[i], n[i + 1])
    else if (command === 'C' || command === 'Q') {
      const size = command === 'C' ? 6 : 4
      for (let i = 0; i + size <= n.length; i += size) {
        const p = [x, y, ...n.slice(i, i + size)]
        for (let step = 1; step <= 40; step++) {
          const t = step / 40
          const u = 1 - t
          const at = (o: number) =>
            command === 'C'
              ? u ** 3 * p[o] + 3 * u * u * t * p[o + 2] + 3 * u * t * t * p[o + 4] + t ** 3 * p[o + 6]
              : u * u * p[o] + 2 * u * t * p[o + 2] + t * t * p[o + 4]
          add(at(0), at(1))
        }
        x = p[size]
        y = p[size + 1]
      }
    }
  }
  return x1 < x0 ? { x: 0, y: 0, width: 0, height: 0 } : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}
