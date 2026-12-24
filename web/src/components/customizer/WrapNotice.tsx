import { useEffect, useState } from 'react'

import { formatPrice } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import { findFolds, isWrap, isWrapOf, type Fold } from '../../lib/wrap'
import { useEditorStore } from '../../store/editor'

/** Says when artwork is cut by the edge of the garment and lets the customer decide about the rest. */
export default function WrapNotice() {
  const { isHy, locale } = useI18n()
  const side = useEditorStore((s) => s.side)
  const objects = useEditorStore((s) => s.objects)
  const selectedId = useEditorStore((s) => s.selectedId)
  const product = useEditorStore((s) => s.product)
  const colorIndex = useEditorStore((s) => s.colorIndex)
  const [cut, setCut] = useState<{ id: string; folds: Fold[] } | null>(null)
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
        const folds = await findFolds(object, area!, state.mockupUrl(side), state.mockupUrl(other))
        if (!live) return
        if (folds.length && !left.includes(keyOf(object))) {
          found = { id: object.id, folds }
          break
        }
      }
      if (live) setCut(found)
    }, 350)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, side, selectedId, product?.id, colorIndex, possible, left])

  const object = cut && list.find((o) => o.id === cut.id)
  if (!cut || !object) return null

  const carriedOn = objects[other].some((o) => isWrapOf(o.id, object.id))
  const store = useEditorStore.getState()
  const where = other === 'BACK' ? (isHy ? 'հետևում' : 'on the back') : isHy ? 'դիմացից' : 'on the front'
  const rules = product?.customization.pricingRules
  const extra = objects[other].length > 0 ? 0 : ((other === 'BACK' ? rules?.backPrint : rules?.frontPrint) ?? 0)

  return (
    <div className="wrap-notice" role="status" data-testid="wrap-notice">
      <p>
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
            <button type="button" className="btn btn--primary btn--sm" onClick={() => store.startWrap(object.id, cut.folds)} data-testid="wrap-start">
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
