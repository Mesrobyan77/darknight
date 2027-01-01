import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { maskUrl, outline } from '../../lib/garments'
import { roundSleeves } from '../../lib/wrap'
import { useI18n } from '../../lib/i18n'
import { useEditorStore, type SideKey } from '../../store/editor'
import { renderPreview } from './previewRenderer'

/** The garment in the round. Its shape is grown from the photograph's own outline, and each face
 *  wears that side's photograph with the design on it, so what is seen is what the studio shows.
 *  The thickness is an estimate: there are no sewing patterns behind it. */

const WIDE = 10
const TALL = 11.5
const NX = 180
const NY = 207
const DEPTH = 0.75
/** How many cells in from the edge the cloth reaches its full thickness. */
const ROUND = 26
const TEXTURE = 1400

type View = { id: string; hy: string; en: string; turn: number; lift?: number; at?: [number, number]; near?: number }
const VIEWS: View[] = [
  { id: 'front', hy: 'Դիմաց', en: 'Front', turn: 0 },
  { id: 'back', hy: 'Հետև', en: 'Back', turn: 180 },
  { id: 'left', hy: 'Ձախ կողք', en: 'Left side', turn: 90 },
  { id: 'right', hy: 'Աջ կողք', en: 'Right side', turn: -90 },
  { id: 'left-sleeve', hy: 'Ձախ թև', en: 'Left sleeve', turn: 40, at: [3, 1.6], near: 0.7 },
  { id: 'right-sleeve', hy: 'Աջ թև', en: 'Right sleeve', turn: -40, at: [-3, 1.6], near: 0.7 },
  { id: 'top', hy: 'Վերևից', en: 'Top', turn: 0, lift: 80 },
]

type Picture = HTMLImageElement | HTMLCanvasElement

/**
 * The studio photograph has a backdrop, so only the garment is kept. Both faces are given the
 * front's outline: two photographs never match exactly, and where they
 * differed a slit showed down the side. Just outside its own edge a photograph is stretched a
 * little, to fill what the other one's outline asks for.
 */
async function cutOut(picture: HTMLImageElement, ownUrl: string, frontUrl: string): Promise<{ cloth: Picture; shape: Picture }> {
  const own = maskUrl(ownUrl)
  const front = maskUrl(frontUrl)
  if (!own || !front) return { cloth: picture, shape: picture }
  const [mine, outer] = await Promise.all([outline(own), outline(front)])
  const { width: w, height: h } = picture

  const sheet = () => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    return [canvas, canvas.getContext('2d')!] as const
  }
  const [shape, s] = sheet()
  s.drawImage(outer, 0, 0, w, h)

  const [cut, c] = sheet()
  c.drawImage(picture, 0, 0)
  c.globalCompositeOperation = 'destination-in'
  c.drawImage(mine, 0, 0, w, h)

  // Colour runs on past the outline, with no holes in it: seen from the side the picture is read very
  // coarsely, and a see-through edge used to open small holes along the seam. The mesh itself ends there.
  const [dot, one] = sheet()
  dot.width = dot.height = 1
  one.drawImage(cut, 0, 0, 1, 1)
  const [red, green, blue] = one.getImageData(0, 0, 1, 1).data
  const [cloth, k] = sheet()
  k.fillStyle = `rgb(${red},${green},${blue})`
  k.fillRect(0, 0, w, h)
  for (const grow of [1.1, 1.06, 1.03, 1]) k.drawImage(cut, (w - w * grow) / 2, (h - h * grow) / 2, w * grow, h * grow)
  return { cloth, shape }
}

/** How many times finer than the grid the outline is read. */
const FINE = 4

/**
 * One face of the garment as a fine grid, pushed out more the further it is from the edge. Its outermost
 * points are moved onto the outline, so the edge is smooth without cutting anything away by transparency.
 * Both faces are made from the same outline in the same frame: along the seam they share every point.
 */
function face(outer: Picture, back: boolean): THREE.BufferGeometry {
  const fw = NX * FINE + 1
  const fh = NY * FINE + 1
  const probe = document.createElement('canvas')
  probe.width = fw
  probe.height = fh
  const c = probe.getContext('2d', { willReadFrequently: true })!
  c.drawImage(outer, 0, 0, fw, fh)
  const rgba = c.getImageData(0, 0, fw, fh).data
  const cloth = (x: number, y: number) => x >= 0 && y >= 0 && x < fw && y < fh && rgba[(y * fw + x) * 4 + 3]! > 127

  const W = NX + 1
  const inside = new Uint8Array(W * (NY + 1))
  const far = new Float32Array(W * (NY + 1))
  for (let y = 0; y <= NY; y++)
    for (let x = 0; x <= NX; x++) {
      const i = y * W + x
      inside[i] = cloth(x * FINE, y * FINE) ? 1 : 0
      far[i] = inside[i] ? 1e6 : 0
    }
  // Distance to the edge, in two sweeps.
  const relax = (i: number, j: number, cost: number) => {
    if (far[j] + cost < far[i]) far[i] = far[j] + cost
  }
  for (let y = 1; y <= NY; y++)
    for (let x = 1; x < NX; x++) {
      const i = y * W + x
      relax(i, i - 1, 1)
      relax(i, i - W, 1)
      relax(i, i - W - 1, 1.4)
      relax(i, i - W + 1, 1.4)
    }
  for (let y = NY - 1; y >= 0; y--)
    for (let x = NX - 1; x > 0; x--) {
      const i = y * W + x
      relax(i, i + 1, 1)
      relax(i, i + W, 1)
      relax(i, i + W + 1, 1.4)
      relax(i, i + W - 1, 1.4)
    }

  /** The nearest point of cloth to a grid point just outside it, in fine steps. */
  const nearest = (x: number, y: number): [number, number] => {
    const reach = Math.ceil(FINE * 1.5)
    let best: [number, number] = [x, y]
    let least = Infinity
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++) {
        const d = dx * dx + dy * dy
        if (d < least && cloth(x + dx, y + dy)) {
          least = d
          best = [x + dx, y + dy]
        }
      }
    return best
  }

  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let y = 0; y <= NY; y++)
    for (let x = 0; x <= NX; x++) {
      const i = y * W + x
      const near = !inside[i] && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => x + dx >= 0 && x + dx <= NX && inside[i + dy * W + dx]))
      const [fx, fy] = near ? nearest(x * FINE, y * FINE) : [x * FINE, y * FINE]
      const u = fx / (NX * FINE)
      const v = fy / (NY * FINE)
      // The first cells inside stay flat: the two faces have to meet where the cloth ends.
      const t = Math.min(Math.max(far[i] - 1.5, 0) / ROUND, 1)
      // A round shoulder to the edge, with slow soft folds that fade out at the seams.
      const fold = 1 + 0.07 * Math.sin(u * 23 + v * 7) * Math.sin(v * 11 - u * 5)
      const z = DEPTH * Math.sqrt(t * (2 - t)) * fold
      position.push((u - 0.5) * WIDE, (0.5 - v) * TALL, back ? -z : z)
      // The back is photographed from behind, so its picture is read the other way round.
      uv.push(back ? 1 - u : u, 1 - v)
    }
  for (let y = 0; y < NY; y++)
    for (let x = 0; x < NX; x++) {
      const a = y * W + x
      const b = a + 1
      const d = a + W
      const e = d + 1
      if (!(inside[a] || inside[b] || inside[d] || inside[e])) continue
      if (back) index.push(a, b, d, b, e, d)
      else index.push(a, d, b, b, d, e)
    }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** A faint weave, so light catches the cloth as cloth. */
function weave(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  for (let y = 0; y < 128; y += 2)
    for (let x = 0; x < 128; x += 2) {
      const v = 110 + Math.random() * 50
      c.fillStyle = `rgb(${v},${v},${v})`
      c.fillRect(x, y, 2, 2)
    }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(10, 12)
  return texture
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })

interface Scene {
  dress: (side: SideKey, cloth: Picture, shape: Picture) => void
  look: (view: View) => void
  stop: () => void
}

function build(holder: HTMLElement, onTurned: () => void): Scene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  holder.append(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200)
  // The photographs carry their own shading, so the lamps only have to show the shape.
  scene.add(new THREE.AmbientLight(0xffffff, 2.1))
  for (const [x, y, z, power] of [[4, 6, 10, 1.0], [-6, 4, -10, 1.0], [10, 1, 0, 0.35], [-10, 1, 0, 0.35]]) {
    const lamp = new THREE.DirectionalLight(0xffffff, power)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.minDistance = 8
  controls.maxDistance = 40

  const cotton = weave()
  const meshes: Partial<Record<SideKey, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>> = {}

  let waiting = 0
  const draw = () => {
    if (!waiting)
      waiting = requestAnimationFrame(() => {
        waiting = 0
        renderer.render(scene, camera)
      })
  }
  controls.addEventListener('change', draw)
  controls.addEventListener('start', onTurned) // turned by hand: it is none of the named views any more

  /** Far enough for the whole garment in a box of this shape. */
  const whole = () => Math.max(TALL, WIDE / camera.aspect) / (2 * Math.tan((camera.fov * Math.PI) / 360)) + 1
  const look = (view: View) => {
    const distance = whole() * (view.near ?? 1)
    const turn = (view.turn * Math.PI) / 180
    const lift = ((view.lift ?? 0) * Math.PI) / 180
    const [x, y] = view.at ?? [0, 0]
    controls.target.set(x, y, 0)
    camera.position.set(
      x + distance * Math.sin(turn) * Math.cos(lift),
      y + distance * Math.sin(lift),
      distance * Math.cos(turn) * Math.cos(lift),
    )
    controls.update()
    draw()
  }

  let fitted = false
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = holder
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (!fitted) look(VIEWS[0]!)
    fitted = true
    draw()
  }
  const watch = new ResizeObserver(resize)
  watch.observe(holder)
  resize()

  return {
    dress: (side, picture, shape) => {
      const map = new THREE.Texture(picture)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = renderer.capabilities.getMaxAnisotropy()
      map.needsUpdate = true
      const geometry = face(shape, side === 'BACK')
      const mesh = meshes[side]
      if (mesh) {
        mesh.geometry.dispose()
        mesh.material.map?.dispose()
        mesh.geometry = geometry
        mesh.material.map = map
      } else {
        meshes[side] = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.95, bumpMap: cotton, bumpScale: 0.6 }))
        scene.add(meshes[side])
      }
      draw()
    },
    look,
    stop: () => {
      cancelAnimationFrame(waiting)
      watch.disconnect()
      controls.dispose()
      for (const mesh of Object.values(meshes)) {
        mesh.geometry.dispose()
        mesh.material.map?.dispose()
        mesh.material.dispose()
      }
      cotton.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}

/** `pictures` shows an ordered garment, already drawn; without it the studio's own design is shown. */
export default function Garment3D({ pictures }: { pictures?: Record<SideKey, { garmentUrl: string; src: string }> }) {
  const { isHy } = useI18n()
  const holder = useRef<HTMLDivElement>(null)
  const scene = useRef<Scene | null>(null)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<string>(VIEWS[0]!.id)
  const root = useRef<HTMLDivElement>(null)

  const objects = useEditorStore((s) => s.objects)
  const studioFront = useEditorStore((s) => s.mockupUrl('FRONT'))
  const studioBack = useEditorStore((s) => s.mockupUrl('BACK'))
  const frontUrl = pictures?.FRONT.garmentUrl ?? studioFront
  const backUrl = pictures?.BACK.garmentUrl ?? studioBack
  const frontArea = useEditorStore((s) => s.printArea('FRONT'))
  const backArea = useEditorStore((s) => s.printArea('BACK'))

  useEffect(() => {
    try {
      scene.current = build(holder.current!, () => setView(''))
    } catch {
      setFailed(true)
    }
    return () => {
      scene.current?.stop()
      scene.current = null
    }
  }, [])

  // Each face on its own, so moving a piece on the front does not repaint the back.
  const useFace = (side: SideKey, url: string | undefined, area: typeof frontArea) => {
    const list = objects[side]
    const [far, farUrl, farArea] = side === 'FRONT' ? [objects.BACK, backUrl, backArea] : [objects.FRONT, frontUrl, frontArea]
    // Only sleeve pieces of the other side reach this one; for anything else it is not painted again.
    const sleeves = JSON.stringify(far.filter((o) => o.region?.endsWith('SLEEVE')).map(({ id, x, y, scaleX, scaleY, rotation, flipX, flipY, opacity, hidden, ...rest }) => [id, x, y, scaleX, scaleY, rotation, flipX, flipY, opacity, hidden, 'src' in rest && rest.src, 'text' in rest && rest.text, 'fill' in rest && rest.fill, 'stroke' in rest && rest.stroke]))
    const src = pictures?.[side].src
    useEffect(() => {
      if (!url || !(src || area)) return
      let gone = false
      const timer = window.setTimeout(async () => {
        const round = src || !farArea ? [] : await roundSleeves(far, farArea, area!, farUrl, url)
        const png = src ?? (await renderPreview({ garmentUrl: url, objects: [...list, ...round], printArea: area!, width: TEXTURE }))
        if (!png || gone) return
        const { cloth, shape } = await cutOut(await load(png), url, frontUrl ?? url)
        if (gone) return
        scene.current?.dress(side, cloth, shape)
        setReady(true)
      }, 150)
      return () => {
        gone = true
        window.clearTimeout(timer)
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [side, url, area, list, frontUrl, src, sleeves])
  }
  useFace('FRONT', frontUrl, frontArea)
  useFace('BACK', backUrl, backArea)

  if (failed)
    return (
      <div className="three" role="status">
        <p className="three__note">{isHy ? 'Այս սարքը 3D չի ցուցադրում։ Շարունակիր 2D-ով։' : 'This device cannot show 3D. Carry on in 2D.'}</p>
      </div>
    )

  return (
    <div className="three" ref={root} data-testid="three" data-ready={ready || undefined}>
      <div className="three__stage" ref={holder} />
      {!ready && <p className="three__note">{isHy ? 'Պատրաստում ենք…' : 'Getting it ready…'}</p>}
      <div className="three__views">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            className="three__view"
            data-testid={'view-' + v.id}
            aria-pressed={view === v.id}
            onClick={() => {
              scene.current?.look(v)
              setView(v.id)
            }}
          >
            {isHy ? v.hy : v.en}
          </button>
        ))}
        {document.fullscreenEnabled && (
          <button
            type="button"
            className="three__view"
            onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen())}
          >
            {isHy ? 'Ամբողջ էկրան' : 'Full screen'}
          </button>
        )}
      </div>
    </div>
  )
}
