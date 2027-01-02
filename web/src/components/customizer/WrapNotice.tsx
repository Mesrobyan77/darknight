import { useEffect, useState } from 'react'

import { formatPrice } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import { findFolds, isWrap, isWrapOf, sourceOf, wayOf, type Cut, type Way } from '../../lib/wrap'
import { useEditorStore } from '../../store/editor'

/** Says when artwork is cut by the edge of the garment and lets the customer decide about the rest. */
export default function WrapNotice() {
  const { isHy, locale } = useI18n()
  const side = useEditorStore((s) => s.side)
  const objects = useEditorStore((s) => s.objects)
  const selectedId = useEditorStore((s) => s.selectedId)
  const product = useEditorStore((s) => s.product)
  const colorIndex = useEditorStore((s) => s.colorIndex)
  const [cut, setCut] = useState<{ id: string; found: Cut } | null>(null)
  /** What was carried on to the side in view, and could be shown differently. */
  const [here, setHere] = useState<{ id: string; found: Cut } | null>(null)
  const [settled, setSettled] = useState<string[]>([])
  /** Artwork the customer chose to leave cut, at the place where they chose it. */
  const [left, setLeft] = useState<string[]>([])

  const other = side === 'FRONT' ? 'BACK' : 'FRONT'
  const possible = useEditorStore.getState().allowedSides().includes(other)
  const list = objects[side]

  useEffect(() => {
    let live = true
    const timer = setTimeout(async () => {
      const state = useEditorStore.getState()
      const area = state.printArea(side)
      let found: typeof cut = null
      // The piece in hand first, then the rest from the top down.
      const order = [...list].filter((o) => !isWrap(o.id)).sort((a, b) => Number(b.id === selectedId) - Number(a.id === selectedId) || b.zIndex - a.zIndex)
      for (const object of possible && area ? order : []) {
        // With another piece in hand, "it carries on, stop?" would be read as said of that one, and take this one's back away.
        if (selectedId && object.id !== selectedId && state.objects[other].some((o) => isWrapOf(o.id, object.id))) continue
        const cutHere = await findFolds(object, area!, state.mockupUrl(side), state.mockupUrl(other))
        if (!live) return
        if (cutHere && !left.includes(keyOf(object))) {
          found = { id: object.id, found: cutHere }
          break
        }
      }
      const wrap = [...list].reverse().find((o) => isWrap(o.id))
      const source = wrap && state.objects[other].find((o) => o.id === sourceOf(wrap.id))
      const sourceArea = state.printArea(other)
      const from = source && sourceArea && (await findFolds(source, sourceArea, state.mockupUrl(other), state.mockupUrl(side)))
      if (!live) return
      setCut(found)
      setHere(source && from ? { id: source.id, found: from } : null)
    }, 350)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, side, selectedId, product?.id, colorIndex, possible, left])

  const object = cut && list.find((o) => o.id === cut.id)
  const shown = here && list.find((o) => isWrapOf(o.id, here.id))
  if (here && shown && !object && !settled.includes(here.id)) {
    const now = wayOf(shown.id)
    const ways: Array<[Way, string]> = [
      ...(here.found.folds.length || now === 'edge' ? [['edge', isHy ? 'Շարունակություն' : 'Carried on'] as [Way, string]] : []),
      ['whole', isHy ? 'Ամբողջ նկարը' : 'All of it'],
      // Mirrored words cannot be read.
      ...(shown.type === 'text' ? [] : [['mirror', isHy ? 'Հայելային' : 'Mirrored'] as [Way, string]]),
    ]
    return (
      <div className="wrap-notice" role="group" aria-label={isHy ? 'Ինչպես երևա այս կողմում' : 'How it looks on this side'} data-testid="wrap-ways">
        <p>
          {now === 'mirror'
            ? isHy ? 'Եզրերը միանում են, բայց գրերը հակառակ կերևան։' : 'The edges meet, but any words read backwards.'
            : isHy ? 'Ինչպե՞ս երևա այս կողմում։' : 'How should it look on this side?'}
        </p>
        <div>
          {ways.map(([way, label]) => (
            <button key={way} type="button" className={'btn btn--sm' + (way === now ? ' btn--primary' : '')} aria-pressed={way === now} onClick={() => way !== now && useEditorStore.getState().startWrap(here.id, here.found, way)}>
              {label}
            </button>
          ))}
          <button type="button" className="btn btn--quiet btn--sm" onClick={() => setSettled([...settled, here.id])} data-testid="wrap-settled">
            {isHy ? 'Լավ է' : 'Done'}
          </button>
        </div>
      </div>
    )
  }
  if (!cut || !object) return null

  const carriedOn = objects[other].some((o) => isWrapOf(o.id, object.id))
  /** Which piece is meant, when it is not the one in hand. */
  const named = list.length > 1 && object.id !== selectedId && object.name ? '«' + object.name + '». ' : ''
  const store = useEditorStore.getState()
  const where = other === 'BACK' ? (isHy ? 'հետևում' : 'on the back') : isHy ? 'դիմացից' : 'on the front'
  const rules = product?.customization.pricingRules
  /** Worked out from where the piece lies now: it may have been moved since the question appeared. */
  const carryOn = async () => {
    const now = useEditorStore.getState()
    const piece = now.objects[side].find((o) => o.id === object.id)
    const area = now.printArea(side)
    if (!piece || !area) return
    const found = (await findFolds(piece, area, now.mockupUrl(side), now.mockupUrl(other))) ?? cut.found
    now.startWrap(piece.id, found, found.folds.length ? 'edge' : 'whole')
  }
  const extra = objects[other].length > 0 ? 0 : ((other === 'BACK' ? rules?.backPrint : rules?.frontPrint) ?? 0)

  return (
    <div className="wrap-notice" role="status" data-testid="wrap-notice">
      <p>
        {named}
        {carriedOn
          ? isHy ? 'Շարունակվում է ' + where + '։' : 'It carries on ' + where + '.'
          : isHy ? 'Մի մասը դուրս է գալիս հագուստի եզրից։ Շարունակե՞լ ' + where + '։' : 'Part of it runs off the edge. Carry on ' + where + '?'}
      </p>
      <div>
        {carriedOn ? (
          <>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => store.setSide(other)}>
              {isHy ? 'Տեսնել' : 'Look'}
            </button>
            <button type="button" className="btn btn--sm" onClick={() => store.stopWrap(object.id)} data-testid="wrap-stop">
              {isHy ? 'Չշարունակել' : 'Do not carry on'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => void carryOn()} data-testid="wrap-start">
              {isHy ? 'Շարունակել' : 'Carry on'}
              {extra > 0 && ' +' + formatPrice(extra, locale)}
            </button>
            <button type="button" className="btn btn--sm" onClick={() => setLeft([...left, keyOf(object)])} data-testid="wrap-leave">
              {isHy ? 'Թողնել այսպես' : 'Leave it'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

const keyOf = (o: { id: string; x: number; y: number; scaleX: number; rotation: number }) => [o.id, Math.round(o.x), Math.round(o.y), o.scaleX, o.rotation].join()
