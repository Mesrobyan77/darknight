import { useState } from 'react'

import { inkFor } from '../../lib/design'
import { homeSpot } from '../../lib/garments'
import { useTemplates } from '../../lib/content'
import { useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { templateObjects, type Template } from './artwork'
import TemplateArt from './TemplateArt'

/** Ready designs for people who do not want to start from an empty garment. */
export default function TemplatesPanel() {
  const { isHy } = useI18n()
  const { templates } = useTemplates()
  const [busy, setBusy] = useState(false)

  const use = async (template: Template) => {
    const store = useEditorStore.getState()
    const area = store.printArea()
    if (!area || busy) return
    setBusy(true)
    const objects = await templateObjects(template, homeSpot(area, store.mockupUrl()), inkFor(store.activeColor()?.colorHex))
    for (const object of objects) useEditorStore.getState().addObject({ ...object, zIndex: undefined })
    setBusy(false)
  }

  return (
    <div className="tool-panel">
      <p className="field__hint mb-3">
        {isHy ? 'Ընտրիր մեկը, հետո սեղմիր բառին և գրիր քոնը։' : 'Pick one, then tap a word and type your own.'}
      </p>
      <div className="template-grid">
        {templates.map((template) => (
          <button key={template.id} type="button" className="template" data-testid={'template-' + template.id} onClick={() => void use(template)}>
            <TemplateArt template={template} />
            <span>{isHy ? template.hy : template.en}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
