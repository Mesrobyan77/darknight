import { homeSpot } from '../../lib/garments'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { createId, inkFor, type DesignObject, type TextDesignObject } from '../../lib/design'
import type { FontEntry } from '../../lib/types'
import { IconAlert, IconType } from '../ui/Icons'

/** Detects Armenian characters so we can warn before they are set in a Latin-only face. */
const ARMENIAN = /[԰-֏ﬓ-ﬗ]/

const PRESETS = [
  { label: 'Գիշերը մերն է', lang: 'hy' },
  { label: 'Արարիր', lang: 'hy' },
  { label: 'Երևան', lang: 'hy' },
  { label: 'Լավագույն հայրիկ', lang: 'hy' },
  { label: 'DARKNESS IS OURS', lang: 'en' },
]

export default function TextPanel() {
  const { t, isHy } = useI18n()
  const [draft, setDraft] = useState('')

  const addObject = useEditorStore((s) => s.addObject)
  const printArea = useEditorStore((s) => s.printArea())
  const garmentHex = useEditorStore((s) => s.activeColor()?.colorHex)

  const fonts = useQuery({
    queryKey: ['fonts'],
    queryFn: () => api.get<{ items: FontEntry[] }>('/fonts'),
    staleTime: 10 * 60_000,
  })

  const addText = (value: string) => {
    const content = value.trim()
    if (!content || !printArea) return

    // Pick a face that can actually render what was typed.
    const needsArmenian = ARMENIAN.test(content)
    const available = fonts.data?.items ?? []
    const font =
      available.find((f) => (needsArmenian ? f.supportedLanguages.includes('HY') : true) && f.category === 'display') ??
      available.find((f) => (needsArmenian ? f.supportedLanguages.includes('HY') : true)) ??
      available[0]

    // Short words start large and long lines small, so a name does not look lost on the chest.
    const longest = Math.max(...content.split('\n').map((line) => line.length))
    const share = Math.min(0.24, Math.max(0.08, 1 / longest))
    const home = homeSpot(printArea, useEditorStore.getState().mockupUrl())
    const fontSize = Math.round(home.widthPx * share)
    const width = home.widthPx
    const height = fontSize * 1.3

    addObject({
      id: createId(),
      type: 'text',
      name: content.slice(0, 24),
      text: content,
      fontFamily: font?.family ?? 'Noto Sans Armenian',
      fontSize,
      fontWeight: '700',
      fill: inkFor(garmentHex),
      textAlign: 'center',
      letterSpacing: 0,
      lineHeight: 1.15,
      uppercase: false,
      x: home.cx - width / 2,
      y: home.cy - height / 2,
      width,
      height,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
    } as DesignObject)

    setDraft('')
  }

  const draftNeedsArmenian = ARMENIAN.test(draft)

  return (
    <div className="tool-panel">
      <div className="field">
        <label className="field__label" htmlFor="text-input">
          {t('studio.addText')}
        </label>
        <textarea
          id="text-input"
          className="textarea"
          rows={3}
          value={draft}
          placeholder={t('studio.textPlaceholder')}
          lang={draftNeedsArmenian ? 'hy' : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addText(draft)
          }}
        />
        <p className="field__hint">
          {isHy
            ? 'Հայերեն կամ անգլերեն։ Գույնն ու չափը կարող ես փոխել «Փոխել» կոճակով։'
            : 'Armenian or English. You can change colour and size afterwards.'}
        </p>
      </div>

      <button
        type="button"
        className="btn btn--primary btn--block"
        onClick={() => addText(draft)}
        disabled={!draft.trim()}
      >
        <IconType size={16} />
        {t('studio.addText')}
      </button>

      <div className="mt-5">
        <p className="eyebrow mb-3">{isHy ? 'Պատրաստի գրություններ' : 'Quick'}</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="chip"
              lang={preset.lang === 'hy' ? 'hy' : undefined}
              onClick={() => addText(preset.label)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {fonts.data && (
        <div className="mt-5">
          <p className="eyebrow mb-3">{t('studio.font')}</p>
          <ul className="font-list">
            {fonts.data.items.map((font) => (
              <li key={font.id} className="font-list__item">
                <span style={{ fontFamily: font.family }} className="font-list__sample">
                  {font.supportedLanguages.includes('HY') ? 'Աա Bb 123' : 'Aa Bb 123'}
                </span>
                <span className="font-list__meta">
                  {font.displayName}
                  {/* Stated honestly, so nobody discovers the gap at print time. */}
                  {!font.supportedLanguages.includes('HY') && (
                    <span className="badge badge--warn ml-2">
                      <IconAlert size={11} />
                      {isHy ? 'Ոչ հայերեն' : 'Latin only'}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export { ARMENIAN }
export type { TextDesignObject }
