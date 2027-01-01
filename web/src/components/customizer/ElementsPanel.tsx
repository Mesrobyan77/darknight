import { useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { ART, artObject, pathRatio } from './artwork'
import { homeSpot } from '../../lib/garments'
import { createId, inkFor, type DesignObject, type ShapeType } from '../../lib/design'

/**
 * Built-in design elements.
 *
 * Deliberately austere: rules, bars, frames, crosses and brackets — the vocabulary of
 * brutalist and editorial graphics, not clip art. Everything here is a real vector object
 * that survives to the production file.
 */

interface ElementSpec {
  id: string
  label: string
  labelHy: string
  /** Preview drawn at 40x40. */
  preview: React.ReactNode
  build: (area: { widthPx: number; heightPx: number }) => Partial<DesignObject> & { type: DesignObject['type'] }
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2 }

const SHAPES: Array<{ type: ShapeType; label: string; labelHy: string; preview: React.ReactNode; ratio: number }> = [
  {
    type: 'rectangle',
    label: 'Rectangle',
    labelHy: 'Ուղղանկյուն',
    ratio: 1,
    preview: <rect x="6" y="6" width="28" height="28" {...stroke} />,
  },
  {
    type: 'circle',
    label: 'Circle',
    labelHy: 'Շրջան',
    ratio: 1,
    preview: <circle cx="20" cy="20" r="14" {...stroke} />,
  },
  {
    type: 'triangle',
    label: 'Triangle',
    labelHy: 'Եռանկյուն',
    ratio: 1,
    preview: <polygon points="20,6 34,34 6,34" {...stroke} />,
  },
  {
    type: 'line',
    label: 'Bar',
    labelHy: 'Գիծ',
    ratio: 0.08,
    preview: <line x1="4" y1="20" x2="36" y2="20" {...stroke} strokeWidth={4} />,
  },
]

const PATHS: ElementSpec[] = [
  {
    id: 'cross',
    label: 'Cross',
    labelHy: 'Խաչ',
    preview: <path d="M20 5v30M5 20h30" {...stroke} />,
    build: (area) => ({
      type: 'path',
      d: 'M50 0 V100 M0 50 H100',
      fill: 'none',
      stroke: '#ffffff',
      strokeWidth: 6,
      width: area.widthPx * 0.3,
      height: area.widthPx * 0.3,
    }),
  },
  {
    id: 'frame',
    label: 'Frame',
    labelHy: 'Շրջանակ',
    preview: (
      <>
        <rect x="5" y="5" width="30" height="30" {...stroke} />
        <rect x="11" y="11" width="18" height="18" {...stroke} strokeWidth={1} />
      </>
    ),
    build: (area) => ({
      type: 'path',
      d: 'M0 0 H100 V100 H0 Z M8 8 H92 V92 H8 Z',
      fill: 'none',
      stroke: '#ffffff',
      strokeWidth: 3,
      width: area.widthPx * 0.7,
      height: area.widthPx * 0.7,
    }),
  },
  {
    id: 'brackets',
    label: 'Brackets',
    labelHy: 'Փակագծեր',
    preview: <path d="M14 6H6v28h8M26 6h8v28h-8" {...stroke} />,
    build: (area) => ({
      type: 'path',
      d: 'M28 0 H0 V100 H28 M72 0 H100 V100 H72',
      fill: 'none',
      stroke: '#ffffff',
      strokeWidth: 5,
      width: area.widthPx * 0.6,
      height: area.widthPx * 0.6,
    }),
  },
  {
    id: 'grid',
    label: 'Grid',
    labelHy: 'Ցանց',
    preview: (
      <>
        <path d="M5 15h30M5 25h30M15 5v30M25 5v30" {...stroke} strokeWidth={1} />
        <rect x="5" y="5" width="30" height="30" {...stroke} strokeWidth={1} />
      </>
    ),
    build: (area) => ({
      type: 'path',
      d: 'M0 0 H100 V100 H0 Z M0 33.3 H100 M0 66.6 H100 M33.3 0 V100 M66.6 0 V100',
      fill: 'none',
      stroke: '#ffffff',
      strokeWidth: 2,
      width: area.widthPx * 0.55,
      height: area.widthPx * 0.55,
    }),
  },
  {
    id: 'arrow',
    label: 'Arrow',
    labelHy: 'Սլաք',
    preview: <path d="M6 20h26M24 11l9 9-9 9" {...stroke} />,
    build: (area) => ({
      type: 'path',
      d: 'M0 50 H86 M70 32 L92 50 L70 68',
      fill: 'none',
      stroke: '#ffffff',
      strokeWidth: 7,
      width: area.widthPx * 0.55,
      height: area.widthPx * 0.55,
    }),
  },
  {
    id: 'burst',
    label: 'Rays',
    labelHy: 'Ճառագայթներ',
    preview: <path d="M20 4v10M20 26v10M4 20h10M26 20h10M9 9l7 7M24 24l7 7M31 9l-7 7M16 24l-7 7" {...stroke} />,
    build: (area) => ({
      type: 'path',
      d: 'M50 0 V26 M50 74 V100 M0 50 H26 M74 50 H100 M15 15 L33 33 M67 67 L85 85 M85 15 L67 33 M33 67 L15 85',
      fill: 'none',
      stroke: '#ffffff',
      strokeWidth: 5,
      width: area.widthPx * 0.5,
      height: area.widthPx * 0.5,
    }),
  },
]

export default function ElementsPanel() {
  const { isHy } = useI18n()
  const addObject = useEditorStore((s) => s.addObject)
  const printArea = useEditorStore((s) => s.printArea())
  const garmentHex = useEditorStore((s) => s.activeColor()?.colorHex)

  const home = printArea ? homeSpot(printArea, useEditorStore.getState().mockupUrl()) : null
  // Ready shapes are sized for the chest, not for the whole garment.
  const chest = { widthPx: home?.widthPx ?? 0, heightPx: home?.widthPx ?? 0 }

  const place = (partial: Partial<DesignObject> & { type: DesignObject['type'] }) => {
    if (!home) return
    const width = partial.width ?? home.widthPx * 0.4
    // Drawn shapes keep their own proportions.
    const height = partial.type === 'path' ? width * pathRatio((partial as { d: string }).d) : (partial.height ?? width)

    // Drawn in whichever ink shows on this garment, so nothing lands invisible.
    const ink = inkFor(garmentHex)
    const colours = partial.type === 'path' ? { stroke: ink } : { fill: ink }

    addObject({
      id: createId(),
      x: home.cx - width / 2,
      y: home.cy - height / 2,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
      ...partial,
      ...colours,
      width,
      height,
    } as DesignObject, { free: true })
  }

  return (
    <div className="tool-panel">
      <p className="eyebrow mb-3">{isHy ? 'Նկարներ' : 'Pictures'}</p>
      <div className="element-grid" data-testid="art-grid">
        {ART.map((art) => (
          <button
            key={art.id}
            type="button"
            className="element"
            title={isHy ? art.hy : art.en}
            aria-label={isHy ? art.hy : art.en}
            onClick={() => home && addObject({ ...artObject(art, home, inkFor(garmentHex)), zIndex: undefined }, { free: true })}
          >
            <svg viewBox="-4 -4 108 110" width="38" height="38" fill="currentColor" aria-hidden="true">
              <path d={art.d} />
            </svg>
          </button>
        ))}
      </div>

      <p className="eyebrow mb-3 mt-6">{isHy ? 'Ձևեր' : 'Shapes'}</p>
      <div className="element-grid">
        {SHAPES.map((shape) => (
          <button
            key={shape.type}
            type="button"
            className="element"
            title={isHy ? shape.labelHy : shape.label}
            aria-label={isHy ? shape.labelHy : shape.label}
            onClick={() => {
              const width = chest.widthPx * 0.45
              place({
                type: 'shape',
                shapeType: shape.type,
                fill: shape.type === 'line' ? '#ffffff' : '#ffffff',
                width,
                height: width * shape.ratio,
              })
            }}
          >
            <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
              {shape.preview}
            </svg>
          </button>
        ))}
      </div>

      <p className="eyebrow mb-3 mt-6">{isHy ? 'Գրաֆիկա' : 'Graphics'}</p>
      <div className="element-grid">
        {PATHS.map((element) => (
          <button
            key={element.id}
            type="button"
            className="element"
            title={isHy ? element.labelHy : element.label}
            aria-label={isHy ? element.labelHy : element.label}
            onClick={() => place(element.build(chest))}
          >
            <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
              {element.preview}
            </svg>
          </button>
        ))}
      </div>

    </div>
  )
}
