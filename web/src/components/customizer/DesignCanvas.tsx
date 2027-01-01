import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as fabric from 'fabric'

import { capitals, useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { formatPrice } from '../../lib/format'
import { constrainToPrintArea, type DesignObject } from '../../lib/design'
import { maskUrl, outline } from '../../lib/garments'
import { calm } from '../../lib/motion'
import { onRegion } from '../../lib/place'
import { buildFabricObject, faceReady, normalizeTextScale, pathInk, readGeometry, stretches, type FabricObject } from './fabricAdapter'

/**
 * The design surface.
 *
 * Two rules shape this component:
 *
 * 1. Fabric owns the scene while the user is interacting. React state is written only
 *    when a gesture ends, so dragging never re-renders the application.
 * 2. The design model owns the truth the rest of the time. Anything that changes it —
 *    the properties panel, undo, switching sides — flows back in through a reconcile
 *    pass that touches only what actually differs.
 */
export default function DesignCanvas({ garmentUrl }: { garmentUrl?: string }) {
  const { isHy } = useI18n()
  const areaRef = useRef<HTMLDivElement>(null)
  const turnRef = useRef<HTMLDivElement>(null)
  const canvasElRef = useRef<HTMLCanvasElement>(null)
  const fabricRef = useRef<fabric.Canvas | null>(null)
  const nodesRef = useRef(new Map<string, FabricObject>())

  /** Set while Fabric itself is the source of a change, to stop a feedback loop. */
  const applyingRef = useRef(false)

  const side = useEditorStore((s) => s.side)
  const objects = useEditorStore((s) => s.objects[s.side])
  const selectedId = useEditorStore((s) => s.selectedId)
  const printArea = useEditorStore((s) => s.printArea())
  const rules = useEditorStore((s) => s.product?.customization?.pricingRules)
  const sidePrice = side === 'FRONT' ? rules?.frontPrint : rules?.backPrint
  const zoom = useEditorStore((s) => s.zoom)

  // The canvas covers the whole photograph, so handles stay reachable when artwork is larger
  // than the garment. Artwork coordinates start at the print area's corner.
  const [stage, setStage] = useState({ width: 0, height: 0 })
  const place = printArea?.placement
  const originX = place ? (place.leftPct / 100) * stage.width : 0
  const originY = place ? (place.topPct / 100) * stage.height : 0
  const scale = printArea && place && stage.width ? ((place.widthPct / 100) * stage.width) / printArea.widthPx : 0

  /* ------------------------------ Turning --------------------------------- */

  // The garment turns over like a real one. The side being left is kept as a picture for the first
  // half of the turn, which is also when the other side is being drawn.
  useEffect(() => {
    let done: (() => void) | undefined
    const stop = useEditorStore.subscribe((state, was) => {
      const garment = areaRef.current
      const turn = turnRef.current
      if (state.side === was.side || state.product?.id !== was.product?.id || !garment || !turn || calm()) return
      done?.()
      const photo = garment.querySelector<HTMLImageElement>('.stage__mockup')
      const art = garment.querySelector<HTMLCanvasElement>('canvas.lower-canvas')
      const [w, h] = [garment.offsetWidth, garment.offsetHeight]
      const ratio = Math.min(devicePixelRatio, 2)
      const ghost = document.createElement('canvas')
      ghost.width = w * ratio
      ghost.height = h * ratio
      ghost.className = 'stage__ghost'
      ghost.style.width = w * state.zoom + 'px'
      const c = ghost.getContext('2d')
      if (!c || !w) return
      if (photo?.complete && photo.naturalWidth) c.drawImage(photo, 0, 0, ghost.width, ghost.height)
      if (art) c.drawImage(art, 0, 0, ghost.width, ghost.height)
      turn.after(ghost)

      const way = state.side === 'BACK' ? 1 : -1
      const at = (degrees: number) => 'perspective(1800px) rotateY(' + degrees * way + 'deg)'
      const timing = { duration: 620, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' }
      const animations = [
        ghost.animate([{ transform: at(0) }, { transform: at(-180) }], timing),
        turn.animate([{ transform: at(180) }, { transform: at(0) }], timing),
      ]
      done = () => {
        done = undefined
        animations.forEach((a) => a.cancel())
        ghost.remove()
      }
      animations[1].onfinish = () => done?.()
    })
    return () => {
      stop()
      done?.()
    }
  }, [])

  /* ------------------------------ Sizing ---------------------------------- */

  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area || !printArea) return

    // Layout size, not the on-screen size: zoom is a transform and must not change the scale.
    const measure = () => {
      if (area.offsetWidth === 0) return
      setStage({ width: area.offsetWidth, height: area.offsetHeight })
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(area)
    return () => observer.disconnect()
  }, [printArea])

  /* --------------------------- Canvas lifecycle --------------------------- */

  useEffect(() => {
    if (!canvasElRef.current || scale === 0) return

    const canvas = new fabric.Canvas(canvasElRef.current, {
      width: stage.width,
      height: stage.height,
      backgroundColor: 'transparent',
      preserveObjectStacking: true,
      selection: true,
      // The canvas owns its gestures; the page scrolls from outside the stage.
      allowTouchScrolling: false,
      enableRetinaScaling: true,
      stopContextMenu: true,
      fireRightClick: false,
      // Artwork stops at the edge of the cloth; the handles do not.
      controlsAboveOverlay: true,
      // Corners always keep the proportions; no key turns that off.
      uniScaleKey: null,
    })
    canvas.setViewportTransform([1, 0, 0, 1, originX, originY])

    const mask = maskUrl(garmentUrl)
    const cutTo = (source: HTMLImageElement) => {
      const image = new fabric.FabricImage(source)
      image.set({
        originX: 'left',
        originY: 'top',
        left: -originX,
        top: -originY,
        scaleX: stage.width / (image.width || 1),
        scaleY: stage.height / (image.height || 1),
      })
      canvas.clipPath = image
      canvas.requestRenderAll()
    }
    if (mask) {
      const ready = outline(mask)
      if (ready instanceof HTMLImageElement) cutTo(ready)
      else {
        // Nothing is shown uncut, unless the outline cannot be had at all.
        const drawing = canvas.lowerCanvasEl
        drawing.style.visibility = 'hidden'
        void ready
          .then((image) => fabricRef.current === canvas && cutTo(image), () => undefined)
          .then(() => (drawing.style.visibility = ''))
      }
      // The other side's, before the garment is turned.
      const { allowedSides, mockupUrl } = useEditorStore.getState()
      for (const each of allowedSides()) {
        const next = maskUrl(mockupUrl(each))
        if (next) void Promise.resolve(outline(next)).catch(() => undefined)
      }
    }

    fabricRef.current = canvas
    nodesRef.current.clear()

    const store = useEditorStore.getState()

    const syncFromFabric = (target: FabricObject, commitHistory: boolean) => {
      const id = target.dnId
      if (!id) return
      const source = useEditorStore.getState().objects[useEditorStore.getState().side].find((o) => o.id === id)
      if (!source) return

      if (source.type === 'text') normalizeTextScale(target as fabric.Textbox)

      const geometry = readGeometry(target, source, { scale })
      const merged = { ...source, ...geometry } as DesignObject
      const constrained = printArea
        ? constrainToPrintArea(merged, printArea.widthPx, printArea.heightPx)
        : merged

      applyingRef.current = true
      if (commitHistory) useEditorStore.getState().commit()
      // Pulled off its sleeve, it is an ordinary piece again and goes its own way.
      const left = constrained.region && printArea && !onRegion(constrained, printArea, garmentUrl)
      useEditorStore.getState().updateObject(id, left ? { ...constrained, region: undefined, pair: undefined } : constrained)
      applyingRef.current = false
    }

    canvas.on('object:modified', (event) => {
      const target = event.target as FabricObject | undefined
      if (target) syncFromFabric(target, true)
    })

    canvas.on('selection:created', (event) => {
      const target = event.selected?.[0] as FabricObject | undefined
      store.select(target?.dnId ?? null)
    })
    canvas.on('selection:updated', (event) => {
      const target = event.selected?.[0] as FabricObject | undefined
      store.select(target?.dnId ?? null)
    })
    canvas.on('selection:cleared', () => store.select(null))

    return () => {
      void canvas.dispose()
      fabricRef.current = null
      nodesRef.current.clear()
    }
    // Recreating on a size change keeps Fabric's internal retina buffers correct.
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.width, stage.height, printArea, side, garmentUrl])

  /* ------------------------------ Reconcile -------------------------------- */

  const reconcile = useCallback(async () => {
    const canvas = fabricRef.current
    if (!canvas || !printArea || scale === 0) return

    const ctx = { scale }
    const nodes = nodesRef.current
    const seen = new Set<string>()

    for (const object of [...objects].sort((a, b) => a.zIndex - b.zIndex)) {
      seen.add(object.id)
      const existing = nodes.get(object.id)

      if (!existing) {
        const built = await buildFabricObject(object, ctx)
        if (!built) continue
        // The scene may have been torn down while the asset was loading.
        if (fabricRef.current !== canvas) return
        nodes.set(object.id, built)
        canvas.add(built)
        continue
      }

      // Only geometry and appearance are pushed back; identity stays put.
      const productionWidth = object.width * object.scaleX
      const productionHeight = object.height * object.scaleY

      existing.set({
        left: (object.x + productionWidth / 2) * scale,
        top: (object.y + productionHeight / 2) * scale,
        angle: object.rotation,
        opacity: object.hidden ? 0 : object.opacity,
        flipX: Boolean(object.flipX),
        flipY: Boolean(object.flipY),
        visible: !object.hidden,
        selectable: !object.locked && !object.hidden,
        evented: !object.locked && !object.hidden,
      })

      if (object.type === 'text') {
        await faceReady(object)
        if (fabricRef.current !== canvas) return
        const textbox = existing as fabric.Textbox
        const content = object.uppercase ? capitals(object.text) : object.text
        textbox.set({
          text: content,
          fontFamily: object.fontFamily,
          fontSize: object.fontSize * scale,
          fontWeight: object.fontWeight,
          fill: object.fill,
          textAlign: object.textAlign,
          charSpacing: object.letterSpacing,
          lineHeight: object.lineHeight,
          width: Math.max(40, productionWidth * scale),
          scaleX: 1,
          scaleY: 1,
        })
      } else if (object.type === 'shape') {
        existing.set({ fill: object.fill, stroke: object.stroke, strokeWidth: object.strokeWidth ?? 0 })
        existing.set({
          scaleX: (productionWidth * scale) / (existing.width || 1),
          scaleY: (productionHeight * scale) / (existing.height || 1),
        })
      } else {
        // The same piece with another picture: its background was taken away or put back.
        if (object.type === 'image' && object.src && existing.dnSrc !== object.src) {
          existing.dnSrc = object.src
          await (existing as unknown as fabric.FabricImage).setSrc(object.src, { crossOrigin: 'anonymous' })
          if (fabricRef.current !== canvas) return
        }
        if (object.type === 'path') existing.set(pathInk(object))
        existing.set({
          scaleX: (productionWidth * scale) / (existing.width || 1),
          scaleY: (productionHeight * scale) / (existing.height || 1),
        })
      }

      existing.setCoords()
    }

    // Remove nodes whose objects are gone.
    for (const [id, node] of nodes) {
      if (!seen.has(id)) {
        canvas.remove(node)
        nodes.delete(id)
      }
    }

    // Stacking order follows z-index rather than insertion order.
    const ordered = [...objects].sort((a, b) => a.zIndex - b.zIndex)
    ordered.forEach((object, index) => {
      const node = nodes.get(object.id)
      if (node) canvas.moveObjectTo(node, index)
    })

    canvas.requestRenderAll()
  }, [objects, printArea, scale])

  useEffect(() => {
    // A change that Fabric itself just made is already on screen.
    if (applyingRef.current) return
    void reconcile()
  }, [reconcile])

  /* ---------------------------- Selection sync ----------------------------- */

  useEffect(() => {
    const canvas = fabricRef.current
    if (!canvas) return

    const active = canvas.getActiveObject() as FabricObject | null
    if (active?.dnId === selectedId) return

    if (!selectedId) {
      canvas.discardActiveObject()
    } else {
      const node = nodesRef.current.get(selectedId)
      if (node) canvas.setActiveObject(node)
    }
    canvas.requestRenderAll()
  }, [selectedId, objects])

  const freed = useEditorStore((s) => s.freed)
  useEffect(() => {
    for (const object of objects) {
      const on = stretches(object) || object.id === freed
      nodesRef.current.get(object.id)?.setControlsVisibility({ ml: on, mr: on })
    }
    fabricRef.current?.requestRenderAll()
  }, [freed, objects, selectedId])

  /* --------------------------- Keyboard shortcuts -------------------------- */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      // Never hijack typing.
      if ((target.tagName === 'INPUT' && !['file', 'checkbox', 'button'].includes((target as HTMLInputElement).type)) || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return

      const store = useEditorStore.getState()
      const id = store.selectedId
      const meta = event.metaKey || event.ctrlKey

      if (meta && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        event.shiftKey ? store.redo() : store.undo()
        return
      }
      if (meta && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        store.redo()
        return
      }
      if (meta && event.key.toLowerCase() === 'd' && id) {
        event.preventDefault()
        store.duplicateObject(id)
        return
      }
      if (!id) return

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        store.removeObject(id)
        return
      }
      if (event.key === 'Escape') {
        store.select(null)
        return
      }

      // Arrow keys nudge: 1 production px, or 20 with Shift.
      const step = event.shiftKey ? 20 : 1
      const object = store.currentObjects().find((o) => o.id === id)
      if (!object || object.locked) return

      const deltas: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      }
      const delta = deltas[event.key]
      if (!delta) return

      event.preventDefault()
      // One step back undoes the whole press, however long the key was held.
      if (!event.repeat) store.commit()
      store.updateObject(id, { x: object.x + delta[0], y: object.y + delta[1] })
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="stage">
      {/* Zoom scales the garment and the artwork together, so the design never drifts
          out of alignment with the shirt it sits on. */}
      <div className="stage__turn" ref={turnRef}>
      <div className="stage__garment" ref={areaRef} style={{ transform: 'scale(' + zoom + ')' }}>
        {/* The garment is real product photography for the selected colourway, not a
            tinted background: changing colour swaps this image. */}
        {garmentUrl && (
          <img src={garmentUrl} alt="" aria-hidden="true" className="stage__mockup" width={1000} height={1150} />
        )}

        {printArea && (
          <div
            className="stage__area"
            data-empty={objects.length === 0}
            style={{
              top: printArea.placement.topPct + '%',
              left: printArea.placement.leftPct + '%',
              width: printArea.placement.widthPct + '%',
              height: printArea.placement.heightPct + '%',
            }}
          >
            <span className="stage__area-label" aria-hidden="true">
              {isHy ? 'Տպիր ուր ուզես' : 'Print anywhere'}
              {sidePrice ? ' · ' + (isHy ? (side === 'FRONT' ? 'դիմացը' : 'հետևը') : side === 'FRONT' ? 'front' : 'back') + ' +' + formatPrice(sidePrice, isHy ? 'hy' : 'en') : ''}
            </span>
          </div>
        )}

        <div className="stage__canvas">
          <canvas ref={canvasElRef} />
        </div>
      </div>
      </div>
    </div>
  )
}
