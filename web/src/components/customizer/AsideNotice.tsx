import { useState } from 'react'

import { bringBack, hasAside } from '../../lib/draft'
import { useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { IconClose } from '../ui/Icons'

/** An unfinished design gave way to another one on this garment: it is kept, and comes back with one press. */
export default function AsideNotice({ slug }: { slug: string }) {
  const { isHy } = useI18n()
  const [later, setLater] = useState(false)
  // Drawn anew with every change of the design, so the list is read as it is now.
  useEditorStore((s) => s.objects)
  if (later || !hasAside(slug)) return null

  const swap = () => {
    const back = bringBack(slug)
    if (!back) return
    const state = useEditorStore.getState()
    state.commit()
    state.setColorIndex(back.colorIndex)
    useEditorStore.setState({
      objects: back.objects,
      printConfiguration: back.printConfiguration,
      selectedId: null,
      dirty: true,
    })
  }

  return (
    <div className="aside-notice" role="status" data-testid="aside-notice">
      <p>{isHy ? 'Քո մյուս ձևավորումը պահված է։' : 'Your other design is kept.'}</p>
      <button type="button" className="btn btn--primary btn--sm" onClick={swap} data-testid="aside-back">
        {isHy ? 'Բացել այն' : 'Open it'}
      </button>
      <button type="button" className="btn btn--quiet btn--sm" onClick={() => setLater(true)} aria-label={isHy ? 'Հետո' : 'Later'}>
        <IconClose size={15} />
      </button>
    </div>
  )
}
