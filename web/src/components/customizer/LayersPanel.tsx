import { useState } from 'react'

import { useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { defaultName } from '../../lib/design'
import {
  IconCopy,
  IconEye,
  IconEyeOff,
  IconLock,
  IconTrash,
  IconType,
  IconUnlock,
} from '../ui/Icons'

/**
 * Layer list.
 *
 * Ordered top-most first, the way designers read a stack. Order is stored on the design
 * objects themselves, so it survives saving, reloading and production reconstruction.
 */
export default function LayersPanel() {
  const { t, isHy } = useI18n()
  const [renaming, setRenaming] = useState<string | null>(null)

  const objects = useEditorStore((s) => s.objects[s.side])
  const selectedId = useEditorStore((s) => s.selectedId)
  const select = useEditorStore((s) => s.select)
  const toggleLock = useEditorStore((s) => s.toggleLock)
  const toggleHidden = useEditorStore((s) => s.toggleHidden)
  const removeObject = useEditorStore((s) => s.removeObject)
  const duplicateObject = useEditorStore((s) => s.duplicateObject)
  const reorderObject = useEditorStore((s) => s.reorderObject)
  const renameObject = useEditorStore((s) => s.renameObject)

  const ordered = [...objects].sort((a, b) => b.zIndex - a.zIndex)

  if (ordered.length === 0) {
    return (
      <div className="tool-panel">
        <div className="layers-empty">
          <IconType size={22} />
          <p className="layers-empty__title">{t('studio.emptyLayers')}</p>
          <p className="field__hint">{t('studio.addFirst')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="tool-panel">
      <ul className="layers">
        {ordered.map((object, index) => {
          const active = object.id === selectedId
          const label = object.name ?? defaultName(object)

          return (
            <li key={object.id} className="layer" data-active={active}>
              <button
                type="button"
                className="layer__main"
                onClick={() => select(object.id)}
                onDoubleClick={() => setRenaming(object.id)}
              >
                <span className="layer__index numeric">{String(ordered.length - index).padStart(2, '0')}</span>

                <span className="layer__type" aria-hidden="true">
                  {object.type === 'text' ? 'T' : object.type === 'image' ? 'IMG' : object.type === 'svg' ? 'SVG' : '◆'}
                </span>

                {renaming === object.id ? (
                  <input
                    className="layer__rename"
                    defaultValue={label}
                    autoFocus
                    onBlur={(e) => {
                      renameObject(object.id, e.target.value || label)
                      setRenaming(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                      if (e.key === 'Escape') setRenaming(null)
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span className="layer__name">{label}</span>
                )}
              </button>

              <div className="layer__actions">
                <button
                  type="button"
                  className="layer__btn"
                  onClick={() => toggleHidden(object.id)}
                  aria-label={t('studio.hide')}
                  aria-pressed={Boolean(object.hidden)}
                  title={t('studio.hide')}
                >
                  {object.hidden ? <IconEyeOff size={15} /> : <IconEye size={15} />}
                </button>
                <button
                  type="button"
                  className="layer__btn"
                  onClick={() => toggleLock(object.id)}
                  aria-label={t('studio.lock')}
                  aria-pressed={Boolean(object.locked)}
                  title={t('studio.lock')}
                >
                  {object.locked ? <IconLock size={15} /> : <IconUnlock size={15} />}
                </button>
                <button
                  type="button"
                  className="layer__btn"
                  onClick={() => duplicateObject(object.id)}
                  aria-label={t('studio.duplicate')}
                  title={t('studio.duplicate')}
                >
                  <IconCopy size={15} />
                </button>
                <button
                  type="button"
                  className="layer__btn layer__btn--danger"
                  onClick={() => removeObject(object.id)}
                  aria-label={t('studio.delete')}
                  title={t('studio.delete')}
                >
                  <IconTrash size={15} />
                </button>
              </div>

              <div className="layer__order">
                <button
                  type="button"
                  className="layer__btn"
                  onClick={() => reorderObject(object.id, 'up')}
                  disabled={index === 0}
                  aria-label={isHy ? 'Վերև' : 'Move up'}
                >
                  ▲
                </button>
                <button
                  type="button"
                  className="layer__btn"
                  onClick={() => reorderObject(object.id, 'down')}
                  disabled={index === ordered.length - 1}
                  aria-label={isHy ? 'Ներքև' : 'Move down'}
                >
                  ▼
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
