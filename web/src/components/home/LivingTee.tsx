import { useContext, useEffect, useRef, useState } from 'react'

import { ART, type Template } from '../../lib/art'
import { calm } from '../../lib/motion'
import PrintedTee from './PrintedTee'
import { GREY, TeeContext, type Tee } from './tee'

/** The room around the cut-out for the cloth to move and its shadow to fall. */
const PAD = 90
// The page has one moving shirt; these follow the photograph it is drawn on.
let TEE: Tee
let W: number
let H: number
/** Where TemplateArt puts a chest print, as in storefront.css. */
let CHEST: { x: number; y: number; unit: number }
function measure(tee: Tee) {
  TEE = tee
  W = tee.w + 2 * PAD
  H = tee.h + 2 * PAD
  CHEST = { x: PAD + tee.w * tee.x, y: PAD + tee.h * tee.y, unit: (tee.w * tee.width) / 120 }
}
measure(GREY)

const FACE = '"Noto Sans Armenian Black"'

const VERTEX = `attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`

/* The cloth is a height field: rings from every touch, a pull under the finger and a little wind
   at the hem. Its slope moves the photograph and the print together, and catches the light. */
const FRAGMENT = `precision highp float;
varying vec2 uv;
uniform sampler2D tee, now, before;
uniform float time, wind, press;
uniform vec4 pull;
uniform vec4 ring[5];
float height(vec2 p){
  float h = 0.0;
  for (int i = 0; i < 5; i++) {
    float age = ring[i].z;
    float d = distance(p, ring[i].xy);
    h += ring[i].w * sin(d * 34.0 - age * 13.0) * exp(-d * 5.0 - age * 2.6) * smoothstep(0.0, 0.12, age);
  }
  float loose = smoothstep(0.25, 1.0, p.y);
  h += wind * loose * (sin(p.x * 9.0 + time * 2.6 + p.y * 5.0) + 0.5 * sin(p.x * 17.0 - time * 3.7 + p.y * 8.0));
  return h;
}
void main(){
  vec2 p = uv;
  float near = exp(-dot(p - pull.xy, p - pull.xy) * 16.0);
  vec2 shift = pull.zw * near;
  vec2 e = vec2(0.004, 0.0);
  float h = height(p);
  vec2 slope = vec2(height(p + e.xy) - h, height(p + e.yx) - h) / e.x;
  vec2 q = p - shift + slope * 0.0032;
  vec4 cloth = texture2D(tee, q);
  float edge = mix(0.12, 0.72, press);
  float done = smoothstep(edge + 0.004, edge - 0.004, q.y);
  vec4 ink = mix(texture2D(before, q), texture2D(now, q), done);
  float crease = dot(pull.zw, normalize(p - pull.xy + 0.0001)) * near * 2.2;
  float light = 1.0 + clamp(dot(slope, vec2(0.055, -0.04)) - crease, -0.16, 0.12);
  vec3 colour = cloth.rgb * (1.0 - ink.a + ink.rgb) * light;
  float heat = press < 1.0 ? exp(-abs(q.y - edge) * 70.0) * smoothstep(0.0, 0.08, press) * smoothstep(1.0, 0.85, press) : 0.0;
  colour += vec3(1.0, 0.45, 0.12) * heat * 0.75 * cloth.a * step(0.5, cloth.a);
  gl_FragColor = vec4(min(colour, vec3(cloth.a)), cloth.a);
}`

function sheet(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  return [canvas, canvas.getContext('2d')!]
}

/** The same drawing TemplateArt makes, or the customer's own picture, on a clear sheet. */
async function drawPrint(template: Template, picture?: string): Promise<HTMLCanvasElement> {
  const [canvas, c] = sheet()
  c.translate(CHEST.x, CHEST.y)
  c.scale(CHEST.unit, CHEST.unit)
  if (picture) {
    const image = new Image()
    image.src = picture
    await image.decode()
    const fit = Math.min(100 / image.naturalWidth, 112 / image.naturalHeight)
    const [w, h] = [image.naturalWidth * fit, image.naturalHeight * fit]
    c.drawImage(image, -w / 2, -h / 2, w, h)
    return canvas
  }
  c.fillStyle = '#0b0b0b'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const part of template.parts) {
    if ('art' in part) {
      const d = ART.find((a) => a.id === part.art)?.d
      if (!d) continue
      c.save()
      c.translate(-50 * part.width, part.y * 100 - 50 * part.width)
      c.scale(part.width, part.width)
      c.fill(new Path2D(d))
      c.restore()
    } else if ('image' in part) {
      const art = new Image()
      art.src = part.image
      await art.decode().catch(() => undefined)
      if (!art.naturalWidth) continue
      const fit = 100 / Math.max(art.naturalWidth, art.naturalHeight)
      const [w, h] = [art.naturalWidth * fit, art.naturalHeight * fit]
      c.drawImage(art, -w / 2, -h / 2, w, h)
    } else {
      const size = Math.min((part.max ?? 0.26) * 100, (part.fit * 100) / (part.text.length * (part.font ? 0.48 : 0.76)))
      const face = part.font ? '"' + part.font + '"' : FACE
      await document.fonts.load('900 40px ' + face, part.text).catch(() => undefined)
      c.font = '900 ' + size + 'px ' + face
      c.fillText(part.text, 0, part.y * 100)
    }
  }
  return canvas
}

interface Cloth {
  print: (sheet: HTMLCanvasElement) => void
  stop: () => void
}

async function weave(canvas: HTMLCanvasElement, first: HTMLCanvasElement, onLost: () => void): Promise<Cloth | null> {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) return null
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    return s
  }
  const program = gl.createProgram()!
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)

  const photo = new Image()
  photo.src = TEE.src
  await photo.decode()
  const [tee, c] = sheet()
  c.shadowColor = 'rgba(14, 15, 12, 0.36)'
  c.shadowBlur = 46
  c.shadowOffsetY = 32
  c.drawImage(photo, PAD, PAD, TEE.w, TEE.h)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  const p = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(p)
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

  const texture = (unit: number, name: string, source: HTMLCanvasElement) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.uniform1i(gl.getUniformLocation(program, name), unit)
  }
  const fill = (unit: number, source: HTMLCanvasElement) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  }
  texture(0, 'tee', tee)
  texture(1, 'now', first)
  texture(2, 'before', sheet()[0])
  const at = (name: string) => gl.getUniformLocation(program, name)
  const u = { time: at('time'), wind: at('wind'), press: at('press'), pull: at('pull'), ring: at('ring[0]') }

  let current = first
  // The first design is already on the shirt; only what changes later is pressed on.
  let press = 1
  let wind = 1
  const rings = Array.from({ length: 5 }, () => [0, 0, 9, 0])
  let turn = 0
  const pull = { x: 0.5, y: 0.5, dx: 0, dy: 0, vx: 0, vy: 0, tx: 0, ty: 0 }
  let last = 0
  let clock = 0
  let frame = 0
  let seen = true
  let slow = 0

  const draw = (now: number) => {
    // A device that cannot keep up gets fewer pixels first, and then the plain picture.
    if (last && now - last > 55) slow++
    if (slow > 40) {
      frame = 0
      stop()
      onLost()
      return
    }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016)
    last = now
    clock += dt
    press = Math.min(1, press + dt / 0.85)
    wind *= Math.exp(-dt * 0.55)
    for (const r of rings) r[2] += dt
    // A damped spring: pulled cloth swings back past its place once or twice.
    pull.vx += ((pull.tx - pull.dx) * 190 - pull.vx * 13) * dt
    pull.vy += ((pull.ty - pull.dy) * 190 - pull.vy * 13) * dt
    pull.dx += pull.vx * dt
    pull.dy += pull.vy * dt

    const ratio = slow > 12 ? 1 : Math.min(devicePixelRatio, 2)
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }
    gl.uniform1f(u.time, clock)
    gl.uniform1f(u.wind, wind * 0.011)
    gl.uniform1f(u.press, press)
    gl.uniform4f(u.pull, pull.x, pull.y, pull.dx, pull.dy)
    gl.uniform4fv(u.ring, rings.flat())
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    const still =
      press === 1 && wind < 0.02 && rings.every((r) => r[2] > 2.2) && pull.tx === 0 && pull.ty === 0 &&
      Math.abs(pull.dx) + Math.abs(pull.dy) + Math.abs(pull.vx) + Math.abs(pull.vy) < 0.0008
    frame = seen && !still ? requestAnimationFrame(draw) : 0
  }
  const wake = () => {
    if (frame || !seen) return
    last = 0
    frame = requestAnimationFrame(draw)
  }

  const ripple = (x: number, y: number, strength: number) => {
    rings[turn] = [x, y, 0, strength]
    turn = (turn + 1) % rings.length
    wake()
  }
  const point = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    return [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
  }
  let held: number[] | null = null
  let was: number[] | null = null
  const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v))
  const down = (e: PointerEvent) => {
    held = point(e)
    ;[pull.x, pull.y] = held
    ripple(held[0], held[1], 0.05)
  }
  const move = (e: PointerEvent) => {
    const [x, y] = point(e)
    if (held) {
      pull.tx = clamp(x - held[0], 0.13)
      pull.ty = clamp(y - held[1], 0.13)
    } else if (e.pointerType === 'mouse' && was) {
      // Passing over it is a hand brushing the cloth.
      const [dx, dy] = [x - was[0], y - was[1]]
      ;[pull.x, pull.y] = [x, y]
      pull.vx += clamp(dx * 5, 0.35)
      pull.vy += clamp(dy * 5, 0.35)
    }
    was = [x, y]
    wake()
  }
  const up = () => {
    if (held && Math.hypot(pull.dx, pull.dy) > 0.02) ripple(pull.x, pull.y, 0.04)
    held = null
    was = null
    pull.tx = 0
    pull.ty = 0
    wake()
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', up)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', up)
  addEventListener('resize', wake)
  const lost = (e: Event) => {
    e.preventDefault()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lost)
  const watcher = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting
    wake()
  })
  const stop = () => {
    cancelAnimationFrame(frame)
    watcher.disconnect()
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerleave', up)
    removeEventListener('pointerup', up)
    removeEventListener('pointercancel', up)
    removeEventListener('resize', wake)
    canvas.removeEventListener('webglcontextlost', lost)
    for (const t of [0, 1, 2]) {
      gl.activeTexture(gl.TEXTURE0 + t)
      gl.bindTexture(gl.TEXTURE_2D, null)
    }
  }
  watcher.observe(canvas)
  wake()

  return {
    print: (next) => {
      fill(2, current)
      fill(1, next)
      current = next
      press = 0
      wind = Math.max(wind, 0.35)
      ripple(0.5, 0.42, 0.035)
    },
    stop,
  }
}

/**
 * The hero shirt as cloth: it gives under the finger, and a new design is pressed onto it from
 * the collar down. Without WebGL, or with reduced motion, it is the plain cut-out.
 */
/** Woven anew when the photograph under it changes. */
export default function LivingTee(props: { template: Template; picture?: string }) {
  const tee = useContext(TeeContext)
  measure(tee)
  return <Living key={tee.src} {...props} />
}

function Living({ template, picture }: { template: Template; picture?: string }) {
  const holder = useRef<HTMLSpanElement>(null)
  const cloth = useRef<Cloth | null>(null)
  const [live, setLive] = useState(false)
  const key = picture ?? JSON.stringify(template.parts)
  const latest = useRef({ template, picture, key })
  latest.current = { template, picture, key }
  const shown = useRef('')

  useEffect(() => {
    if (calm()) return
    let gone = false
    // Made here rather than in the markup: a canvas gives its context only once.
    const canvas = document.createElement('canvas')
    canvas.className = 'tee__cloth'
    canvas.setAttribute('aria-hidden', 'true')
    holder.current!.append(canvas)
    const start = latest.current
    void drawPrint(start.template, start.picture)
      .then((first) => weave(canvas, first, () => setLive(false)))
      .then((made) => {
        if (gone) return made?.stop()
        if (!made) return
        cloth.current = made
        shown.current = start.key
        setLive(true)
      })
      .catch(() => undefined)
    return () => {
      gone = true
      cloth.current?.stop()
      cloth.current = null
      canvas.remove()
    }
  }, [])

  useEffect(() => {
    if (!live || shown.current === key) return
    let current = true
    // Typing settles for a moment first, so the press does not start over on every letter.
    const timer = setTimeout(() => {
      void drawPrint(latest.current.template, latest.current.picture).then((next) => {
        if (!current) return
        shown.current = key
        cloth.current?.print(next)
      })
    }, 140)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [key, live])

  return (
    <span ref={holder} className="living" data-live={live || undefined}>
      <PrintedTee template={template} picture={picture} eager />
    </span>
  )
}
