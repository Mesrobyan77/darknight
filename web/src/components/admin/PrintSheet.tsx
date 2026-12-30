import { useRef } from 'react'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { maskUrl } from '../../lib/garments'
import { useI18n } from '../../lib/i18n'
import { placeOf } from '../../lib/printPlace'
import { regionLabel } from '../../lib/adminLabels'
import { sideLabel } from '../../lib/exportFile'
import type { PrintAreaSpec } from '../../lib/types'

interface Element {
  kind: string
  text?: string
  wrap: boolean
  leftMm: number
  topMm: number
  widthMm: number
  heightMm: number
}

/** One print file: its size is the file's own, empty margins of the picture included. */
interface PrintFile {
  id: string
  region: string
  widthMm: number
  heightMm: number
  fromCollarMm?: number
  fromCentreMm?: number
  fromCuffMm?: number
}

interface Side {
  side: 'FRONT' | 'BACK'
  art: string
  widthMm: number
  heightMm: number
  elements: Element[]
  files: PrintFile[]
  garmentUrl?: string
  placement?: PrintAreaSpec['placement']
}

const cm = (mm: number) => (Math.round(Math.abs(mm) / 5) / 2).toLocaleString('hy-AM')

/** A file's size is said as the print centre says it, to the millimetre. */
const exact = (mm: number) => (Math.round(mm) / 10).toLocaleString('en', { maximumFractionDigits: 1 })

const KIND: Record<string, [string, string]> = {
  image: ['Նկար', 'Picture'],
  svg: ['Նկար', 'Drawing'],
  text: ['Գրություն', 'Words'],
  shape: ['Պատկեր', 'Shape'],
  path: ['Նկար', 'Drawing'],
  group: ['Խումբ', 'Group'],
}

/**
 * The sheet the person at the press works from: each printed side of one ordered garment, the
 * artwork where it goes, and every piece measured from the collar and the middle line.
 */
export default function PrintSheet({ itemId, title }: { itemId: string; title: string }) {
  const { isHy } = useI18n()
  const sheet = useRef<HTMLDivElement>(null)
  const query = useQuery({
    // Its own key: a status change or a note must not have every sheet drawn again.
    queryKey: ['print-sheet', itemId],
    queryFn: () => api.get<{ sides: Side[] }>('/admin/production/sheet/' + itemId),
    staleTime: Infinity,
  })

  if (query.isLoading) return <p className="meta">{isHy ? 'Թերթիկը պատրաստվում է...' : 'Preparing the sheet...'}</p>
  if (query.isError)
    return (
      <p className="notice notice--info">
        {isHy ? 'Թերթիկը չստացվեց։ ' : 'The sheet could not be made. '}
        <button type="button" className="link" onClick={() => void query.refetch()}>
          {isHy ? 'Փորձել նորից' : 'Try again'}
        </button>
      </p>
    )

  const print = () => {
    const node = sheet.current
    if (!node) return
    node.classList.add('print-now')
    window.addEventListener('afterprint', () => node.classList.remove('print-now'), { once: true })
    window.print()
  }

  return (
    <div className="print-sheet" ref={sheet} data-testid="print-sheet">
      <div className="print-sheet__head">
        <strong>{title}</strong>
        <button type="button" className="btn btn--ghost btn--sm print-sheet__button" onClick={print}>
          {isHy ? 'Տպել թերթիկը' : 'Print the sheet'}
        </button>
      </div>
      <div className="print-sheet__sides">
        {query.data!.sides.map((side) => (
          <SheetSide key={side.side} side={side} isHy={isHy} />
        ))}
      </div>
      <p className="meta">
        {isHy
          ? 'Ֆայլը կարող է երևացող մասից մեծ լինել. նկարի դատարկ եզրերն էլ ֆայլի մեջ են։ Տեղերը մոտավոր են (լուսանկարի վրայից)։ Մեջտեղի գծից ձախ ու աջ՝ ինչպես նայում ես նկարին, իսկ ձախ ու աջ թևը՝ հագնողինն է։'
          : 'A file may be larger than what is seen: the empty margins of a picture belong to it. Places are approximate (taken from the photograph). Left and right of the middle line are as you look at the picture; the left and right sleeve are the wearer’s.'}
      </p>
    </div>
  )
}

function SheetSide({ side, isHy }: { side: Side; isHy: boolean }) {
  const { placement, garmentUrl } = side
  // Without a place on the photograph there is nothing to measure from but the artwork's own box.
  const known = placement ? placeOf(garmentUrl) : undefined
  // Stage units: the photograph is 1000 wide and 1150 high.
  const mmPerUnit = placement ? side.widthMm / (placement.widthPct * 10) : 1
  const areaLeft = placement ? placement.leftPct * 10 : 0
  const areaTop = placement ? placement.topPct * 11.5 : 0
  const centre = known?.centre ?? areaLeft + side.widthMm / mmPerUnit / 2
  const neck = known?.neck ?? areaTop
  const mask = maskUrl(garmentUrl)

  const boxes = side.elements.map((element) => {
    const x = areaLeft + element.leftMm / mmPerUnit
    const y = areaTop + element.topMm / mmPerUnit
    const w = element.widthMm / mmPerUnit
    const h = element.heightMm / mmPerUnit
    return { element, x, y, w, h, down: (y - neck) * mmPerUnit, aside: (x + w / 2 - centre) * mmPerUnit }
  })

  const Aside = (mm: number) => (
    <span>
      {isHy ? 'Մեջտեղի գծից' : 'From the middle line'}՝{' '}
      <b>
        {Math.abs(mm) < 7.5
          ? isHy ? 'ուղիղ մեջտեղում' : 'centred'
          : cm(mm) + (isHy ? ' սմ ' : ' cm ') + (mm < 0 ? (isHy ? 'ձախ' : 'left') : isHy ? 'աջ' : 'right')}
      </b>
    </span>
  )

  const Measures = ({ widthMm, heightMm, down, aside }: { widthMm: number; heightMm: number; down: number; aside: number }) => (
    <>
      <span>
        {isHy ? 'Երևացող մասը' : 'What is seen of it'}՝ <b>{cm(widthMm)} × {cm(heightMm)} {isHy ? 'սմ' : 'cm'}</b>
      </span>
      {placement && (
        <>
          <span>
            {known ? (isHy ? 'Օձիքի կարից' : 'From the collar seam') : isHy ? 'Վերևի եզրից' : 'From the top'}՝{' '}
            <b>{cm(down)} {isHy ? 'սմ' : 'cm'} {down < -2 ? (isHy ? 'վերև' : 'up') : isHy ? 'ներքև' : 'down'}</b>
          </span>
          {Aside(aside)}
        </>
      )}
    </>
  )

  return (
    <figure className="print-side">
      <figcaption className="kpi__label">{sideLabel(side.side, isHy)}</figcaption>
      {placement && garmentUrl ? (
        <div className="print-side__stage">
          <img src={garmentUrl} alt="" />
          <div
            className="print-side__art"
            style={mask ? { maskImage: 'url(' + mask + ')', WebkitMaskImage: 'url(' + mask + ')' } : undefined}
          >
            <img src={side.art} alt="" style={{ left: placement.leftPct + '%', top: placement.topPct + '%', width: placement.widthPct + '%' }} />
          </div>
          <svg viewBox="0 0 1000 1150" aria-hidden="true">
            <line className="print-side__guide" x1={centre} x2={centre} y1="0" y2="1150" />
            <line className="print-side__guide" x1={centre - 130} x2={centre + 130} y1={neck} y2={neck} />
            {boxes.map(({ x, y, w, h }, i) => (
              <g key={i}>
                <rect className="print-side__box" x={x} y={y} width={w} height={h} />
                <circle className="print-side__dot" cx={x} cy={y} r="24" />
                <text className="print-side__number" x={x} y={y + 11}>{i + 1}</text>
              </g>
            ))}
          </svg>
        </div>
      ) : (
        <img className="print-side__plain" src={side.art} alt="" />
      )}
      {side.files.map((file) => (
        <div key={file.id} className="print-side__whole notice notice--info" data-testid="print-file">
          <strong>
            {isHy ? 'Տպվող ֆայլ՝ ' : 'Print file: '}
            {regionLabel(file.region, isHy)}, {exact(file.widthMm)} × {exact(file.heightMm)} {isHy ? 'սմ' : 'cm'}
          </strong>
          {file.fromCollarMm !== undefined && (
            <span>
              {isHy ? 'Օձիքի կարից՝ ' : 'From the collar seam: '}
              <b>{cm(file.fromCollarMm)} {isHy ? 'սմ' : 'cm'} {file.fromCollarMm < -2 ? (isHy ? 'վերև' : 'up') : isHy ? 'ներքև' : 'down'}</b>
            </span>
          )}
          {file.fromCentreMm !== undefined && Aside(file.fromCentreMm)}
          {file.fromCuffMm !== undefined && (
            <span>
              {isHy ? 'Թևի ծայրից՝ ' : 'From the end of the sleeve: '}
              <b>{cm(file.fromCuffMm)} {isHy ? 'սմ' : 'cm'}</b>
            </span>
          )}
        </div>
      ))}
      <ol className="print-side__list">
        {boxes.map(({ element, down, aside }, i) => (
          <li key={i}>
            <strong>
              {i + 1}. {KIND[element.kind]?.[isHy ? 0 : 1] ?? element.kind}
              {element.text ? ' «' + element.text + '»' : ''}
            </strong>
            {element.wrap && <span className="meta">{isHy ? 'մյուս կողմից շարունակվող մասը' : 'carried over from the other side'}</span>}
            {Measures({ widthMm: element.widthMm, heightMm: element.heightMm, down, aside })}
          </li>
        ))}
      </ol>
    </figure>
  )
}
