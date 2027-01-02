import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { regionsHere } from '../../lib/place'
import { assessPrintQuality, type DesignObject, type PlacedRegion, type TextDesignObject, hardToSee } from '../../lib/design'
import type { FontEntry } from '../../lib/types'
import { ARMENIAN } from './TextPanel'
import CutBackground from './CutBackground'
import {
  IconAlert,
  IconCenter,
  IconCopy,
  IconFlipH,
  IconFlipV,
  IconLock,
  IconUnlock,
  IconTrash,
} from '../ui/Icons'

const SWATCHES = ['#ffffff', '#e8e2d9', '#0b0b0b', '#d94f2b', '#c9a227', '#5b6472', '#6ea87a', '#8b5cf6']

const SWATCH_NAME: Record<string, [string, string]> = {
  '#ffffff': ['Սպիտակ', 'White'],
  '#e8e2d9': ['Բաց բեժ', 'Bone'],
  '#0b0b0b': ['Սև', 'Black'],
  '#d94f2b': ['Նարնջագույն', 'Orange'],
  '#c9a227': ['Ոսկեգույն', 'Gold'],
  '#5b6472': ['Մոխրագույն', 'Slate'],
  '#6ea87a': ['Կանաչ', 'Green'],
  '#8b5cf6': ['Մանուշակագույն', 'Violet'],
}

const ALIGN_LABEL = {
  left: ['Ձախ', 'Left'],
  center: ['Մեջտեղ', 'Centre'],
  right: ['Աջ', 'Right'],
} as const

const PART: Record<PlacedRegion, [string, string]> = {
  LEFT_SLEEVE: ['Ձախ թև', 'Left sleeve'],
  RIGHT_SLEEVE: ['Աջ թև', 'Right sleeve'],
  LEFT_SIDE: ['Ձախ կողք', 'Left side'],
  RIGHT_SIDE: ['Աջ կողք', 'Right side'],
}

function AlignGlyph({ align }: { align: 'left' | 'center' | 'right' }) {
  const x = align === 'left' ? 2 : align === 'center' ? 5 : 8
  return (
    <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true" stroke="currentColor" strokeWidth="1.6">
      <path d={'M2 2h14M' + x + ' 7h8M2 12h14'} />
    </svg>
  )
}

/**
 * Contextual properties for the selected object.
 *
 * Numeric fields commit on change but only push an undo step when the interaction ends,
 * so dragging a slider produces one history entry rather than fifty.
 */
export default function PropertiesPanel() {
  const { t, isHy } = useI18n()

  const selected = useEditorStore((s) => (s.selectedId ? s.objects[s.side].find((o) => o.id === s.selectedId) : null))
  const printArea = useEditorStore((s) => s.printArea())
  const update = useEditorStore((s) => s.updateObject)
  const commit = useEditorStore((s) => s.commit)
  const remove = useEditorStore((s) => s.removeObject)
  const duplicate = useEditorStore((s) => s.duplicateObject)
  const center = useEditorStore((s) => s.centerObject)
  const garmentUrl = useEditorStore((s) => s.mockupUrl())
  const garmentHex = useEditorStore((s) => s.activeColor()?.colorHex)
  const sidePanels = useEditorStore((s) => Boolean(s.product?.customization?.sidePanels))
  const freed = useEditorStore((s) => s.freed !== null && s.freed === s.selectedId)
  const { setFreed, placeOn, onBothSleeves, unpair } = useEditorStore.getState()

  const fonts = useQuery({
    queryKey: ['fonts'],
    queryFn: () => api.get<{ items: FontEntry[] }>('/fonts'),
    staleTime: 10 * 60_000,
  })

  if (!selected || !printArea) {
    return (
      <div className="tool-panel">
        <p className="field__hint">
          {isHy ? 'Նախ սեղմիր շապիկի վրայի նկարին կամ տեքստին, հետո այստեղ կփոխես գույնը և չափը։' : 'Tap your picture or text on the garment first, then change its colour and size here.'}
        </p>
      </div>
    )
  }

  const set = (patch: Partial<DesignObject>) => update(selected.id, patch)
  const width = selected.width * selected.scaleX
  const height = selected.height * selected.scaleY
  const perCm = (10 * printArea.widthPx) / printArea.widthMm

  /* Real print quality for the placed size — a measurement, not a label. */
  const quality =
    selected.type === 'image' && selected.naturalWidth && selected.naturalHeight
      ? assessPrintQuality(
          selected.naturalWidth,
          selected.naturalHeight,
          width,
          height,
          printArea.widthPx,
          printArea.widthMm,
        )
      : null

  const text = selected.type === 'text' ? (selected as TextDesignObject) : null
  const activeFont = fonts.data?.items.find((f) => f.family === text?.fontFamily)
  const armenianInLatinFont =
    text && ARMENIAN.test(text.text) && activeFont && !activeFont.supportedLanguages.includes('HY')

  return (
    <div className="tool-panel">
      <div className="prop-actions">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => center(selected.id, 'both')}>
          <IconCenter size={15} />
          {t('studio.center')}
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => duplicate(selected.id)} aria-label={t('studio.duplicate')} title={t('studio.duplicate')}>
          <IconCopy size={15} />
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => {
            commit()
            set({ flipX: !selected.flipX })
          }}
          aria-pressed={Boolean(selected.flipX)}
          aria-label={isHy ? 'Հայելի հորիզոնական' : 'Flip horizontal'}
        >
          <IconFlipH size={15} />
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => {
            commit()
            set({ flipY: !selected.flipY })
          }}
          aria-pressed={Boolean(selected.flipY)}
          aria-label={isHy ? 'Հայելի ուղղահայաց' : 'Flip vertical'}
        >
          <IconFlipV size={15} />
        </button>
        <button type="button" className="btn btn--danger btn--sm" onClick={() => remove(selected.id)} aria-label={t('studio.delete')} title={t('studio.delete')}>
          <IconTrash size={15} />
        </button>
      </div>

      {quality && (
        <div className={'quality quality--' + (quality.quality === 'LOW' ? 'low' : 'excellent')}>
          <div className="quality__head">
            <strong>
              {quality.quality === 'LOW'
                ? isHy ? 'Նկարը փոքր է այս չափի համար' : 'The picture is too small for this size'
                : isHy ? 'Նկարը հստակ կտպվի' : 'The picture will print clearly'}
            </strong>
          </div>
          <p className="quality__detail numeric">
            {isHy ? 'Չափը հագուստի վրա՝ ' : 'Size on the garment: '}
            {(quality.printedWidthMm / 10).toFixed(1)} × {(quality.printedHeightMm / 10).toFixed(1)} {isHy ? 'սմ' : 'cm'}
          </p>
          {quality.quality === 'LOW' && (
            <>
              <p className="quality__hint">
                <IconAlert size={13} />
                {isHy
                  ? 'Այս չափով նկարը տպագրության մեջ մշուշոտ կստացվի։'
                  : 'At this size the picture would look blurry when printed.'}
              </p>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                data-testid="make-sharp"
                onClick={() => {
                  commit()
                  const mmPerPx = printArea.widthMm / printArea.widthPx
                  const widthPx = (((selected as { naturalWidth?: number }).naturalWidth ?? 0) * 25.4) / 170 / mmPerPx
                  const factor = widthPx / (selected.width * selected.scaleX)
                  const w = selected.width * selected.scaleX * factor
                  const h = selected.height * selected.scaleY * factor
                  set({
                    scaleX: selected.scaleX * factor,
                    scaleY: selected.scaleY * factor,
                    x: selected.x + (selected.width * selected.scaleX - w) / 2,
                    y: selected.y + (selected.height * selected.scaleY - h) / 2,
                  })
                }}
              >
                {isHy ? 'Փոքրացնել՝ հստակ տպելու համար' : 'Make it print sharp'}
              </button>
            </>
          )}
        </div>
      )}

      {selected.type === 'image' && !selected.id.endsWith('-wrap') && <CutBackground key={selected.id} object={selected} />}

      {/* -------------------------------- Place ------------------------------- */}
      {!selected.id.endsWith('-wrap') && regionsHere(garmentUrl, sidePanels).length > 0 && (
        <div className="field" data-testid="place-on">
          <span className="field__label">{isHy ? 'Որտե՞ղ դնել' : 'Where to put it'}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="chip" aria-pressed={!selected.region} onClick={() => selected.region && placeOn(selected.id, null)}>
              {isHy ? 'Մեջտեղում' : 'Middle'}
            </button>
            {regionsHere(garmentUrl, sidePanels).map((part) => (
              <button key={part} type="button" className="chip" data-testid={'place-' + part} aria-pressed={selected.region === part} onClick={() => selected.region !== part && placeOn(selected.id, part)}>
                {PART[part][isHy ? 0 : 1]}
              </button>
            ))}
          </div>
          {selected.region && (
            <span className="field__hint">{isHy ? 'Ձախն ու աջը հագնողինն են։ Նկարի այն մասը, որ անցնում է թևի հետև, նույնպես կտպվի. նայիր 3D-ով։' : "Left and right are the wearer's. What goes round the sleeve is printed too: look in 3D."}</span>
          )}
          {selected.region?.endsWith('SLEEVE') &&
            (selected.pair ? (
              <button type="button" className="btn btn--ghost btn--sm w-fit" data-testid="sleeves-apart" onClick={() => unpair(selected.id)}>
                <IconUnlock size={15} />
                {isHy ? 'Թևերը փոխել առանձին' : 'Change the sleeves separately'}
              </button>
            ) : (
              <button type="button" className="btn btn--ghost btn--sm w-fit" data-testid="sleeves-both" onClick={() => onBothSleeves(selected.id)}>
                <IconCopy size={15} />
                {isHy ? 'Նույնը դնել մյուս թևին' : 'Put the same on the other sleeve'}
              </button>
            ))}
        </div>
      )}

      {/* -------------------------------- Text -------------------------------- */}
      {text && (
        <>
          <div className="field">
            <label className="field__label" htmlFor="prop-text">
              {t('studio.text')}
            </label>
            <textarea
              id="prop-text"
              className="textarea"
              rows={2}
              value={text.text}
              lang={ARMENIAN.test(text.text) ? 'hy' : undefined}
              onFocus={commit}
              onChange={(e) => set({ text: e.target.value } as Partial<DesignObject>)}
            />
          </div>

          {armenianInLatinFont && (
            <div className="notice notice--warn">
              <IconAlert size={15} />
              <p>
                {isHy
                  ? '«' + activeFont!.displayName + '» տառատեսակը հայերեն չի պարունակում։ Ընտրիր այլ տառատեսակ։'
                  : activeFont!.displayName + ' has no Armenian glyphs. Choose another font.'}
              </p>
            </div>
          )}

          <div className="field">
            <label className="field__label" htmlFor="prop-font">
              {t('studio.font')}
            </label>
            <select
              id="prop-font"
              className="select"
              value={text.fontFamily}
              onChange={(e) => {
                commit()
                set({ fontFamily: e.target.value } as Partial<DesignObject>)
              }}
            >
              {(fonts.data?.items ?? []).map((font) => (
                <option key={font.id} value={font.family}>
                  {font.displayName}
                  {!font.supportedLanguages.includes('HY') ? (isHy ? ' (միայն անգլերեն)' : ' (Latin only)') : ''}
                </option>
              ))}
            </select>
          </div>

          <Slider
            label={t('studio.fontSize')}
            value={text.fontSize}
            min={20}
            max={Math.min(4000, Math.round(printArea.widthPx * 0.5))}
            step={2}
            format={(v) => ((v * printArea.widthMm) / printArea.widthPx / 10).toFixed(1) + (isHy ? ' սմ' : ' cm')}
            onChange={(v) => set({ fontSize: v } as Partial<DesignObject>)}
            onCommit={commit}
          />

          <div className="field">
            <span className="field__label">{t('studio.align')}</span>
            <div className="segmented">
              {(['left', 'center', 'right'] as const).map((align) => (
                <button
                  key={align}
                  type="button"
                  aria-pressed={text.textAlign === align}
                  aria-label={ALIGN_LABEL[align][isHy ? 0 : 1]}
                  title={ALIGN_LABEL[align][isHy ? 0 : 1]}
                  onClick={() => {
                    commit()
                    set({ textAlign: align } as Partial<DesignObject>)
                  }}
                >
                  <AlignGlyph align={align} />
                </button>
              ))}
              <button
                type="button"
                aria-pressed={Boolean(text.uppercase)}
                onClick={() => {
                  commit()
                  set({ uppercase: !text.uppercase } as Partial<DesignObject>)
                }}
                title={isHy ? 'Մեծատառ' : 'Uppercase'}
              >
                AA
              </button>
            </div>
          </div>

          <ColorField
            label={t('studio.textColor')}
            value={text.fill}
            onChange={(v) => set({ fill: v } as Partial<DesignObject>)}
            onCommit={commit}
          />
        </>
      )}

      {/* ------------------------------- Shape -------------------------------- */}
      {selected.type === 'shape' && (
        <ColorField
          label={t('studio.color')}
          value={selected.fill}
          onChange={(v) => set({ fill: v } as Partial<DesignObject>)}
          onCommit={commit}
        />
      )}

      {selected.type === 'path' && (
        <ColorField
          label={t('studio.color')}
          value={selected.stroke ?? selected.fill}
          onChange={(v) => set({ stroke: v, fill: selected.fill === 'none' ? 'none' : v } as Partial<DesignObject>)}
          onCommit={commit}
        />
      )}

      {hardToSee(selected, garmentHex) && (
        <div className="notice notice--warn" data-testid="hard-to-see">
          <IconAlert size={15} />
          <p>{isHy ? 'Այս գույնը հագուստի վրա գրեթե չի երևա։ Ընտրիր ուրիշը։' : 'This colour will hardly show on the garment. Pick another.'}</p>
        </div>
      )}

      {/* ----------------------------- Transform ------------------------------ */}
      <Slider
        label={t('studio.rotation')}
        value={Math.round(selected.rotation)}
        min={-180}
        max={180}
        step={1}
        suffix="°"
        onChange={(v) => set({ rotation: v })}
        onCommit={commit}
      />

      {selected.type !== 'text' && (
        <Slider
          label={t('studio.size')}
          value={Math.round((width / printArea.widthPx) * 100)}
          min={5}
          max={150}
          step={1}
          suffix="%"
          onChange={(v) => {
            const targetWidth = (printArea.widthPx * v) / 100
            const ratio = targetWidth / (selected.width * selected.scaleX)
            set({
              scaleX: selected.scaleX * ratio,
              scaleY: selected.scaleY * ratio,
              // Grow from the centre so the object does not crawl toward a corner.
              x: selected.x - (targetWidth - width) / 2,
              y: selected.y - (height * ratio - height) / 2,
            })
          }}
          onCommit={commit}
        />
      )}

      {selected.type !== 'text' && (
        <div className="field" data-testid="size-cm">
          <span className="field__label">{isHy ? 'Չափը (սմ)' : 'Size (cm)'}</span>
          <div className="prop-size">
            {(['width', 'height'] as const).map((edge) => {
              const now = edge === 'width' ? width : height
              return (
                <CmField
                  key={edge}
                  label={edge === 'width' ? (isHy ? 'Լայնք' : 'Width') : isHy ? 'Բարձրություն' : 'Height'}
                  value={now / perCm}
                  // As far as the slider goes: half as wide again as the garment.
                  max={(1.5 * (edge === 'width' || !freed ? printArea.widthMm * (edge === 'width' ? 1 : height / width) : printArea.heightMm)) / 10}
                  onCommit={commit}
                  onChange={(cm) => {
                    const ratio = (cm * perCm) / now
                    const [kx, ky] = freed ? (edge === 'width' ? [ratio, 1] : [1, ratio]) : [ratio, ratio]
                    set({ scaleX: selected.scaleX * kx, scaleY: selected.scaleY * ky, x: selected.x - (width * kx - width) / 2, y: selected.y - (height * ky - height) / 2 })
                  }}
                />
              )
            })}
            {selected.type !== 'shape' && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                data-testid="proportions"
                aria-pressed={!freed}
                aria-label={isHy ? 'Պահել համամասնությունը' : 'Keep the proportions'}
                title={isHy ? 'Պահել համամասնությունը' : 'Keep the proportions'}
                onClick={() => setFreed(freed ? null : selected.id)}
              >
                {freed ? <IconUnlock size={15} /> : <IconLock size={15} />}
              </button>
            )}
          </div>
          {freed && <span className="field__hint">{isHy ? 'Հիմա նկարը կարող է ձգվել։' : 'The picture can now be stretched.'}</span>}
        </div>
      )}

      {/* Rarely needed, so it stays out of the way until asked for. */}
      <details className="prop-more">
        <summary>{isHy ? 'Ավելի շատ գործիքներ (պարտադիր չէ)' : 'More options'}</summary>
        <div className="prop-more__body">
          {text && (
            <>
          <Slider
            label={t('studio.letterSpacing')}
            value={text.letterSpacing}
            min={-100}
            max={600}
            step={10}
            onChange={(v) => set({ letterSpacing: v } as Partial<DesignObject>)}
            onCommit={commit}
          />

          <Slider
            label={t('studio.lineHeight')}
            value={Math.round(text.lineHeight * 100)}
            min={70}
            max={220}
            step={5}
            format={(v) => (v / 100).toFixed(2)}
            onChange={(v) => set({ lineHeight: v / 100 } as Partial<DesignObject>)}
            onCommit={commit}
          />

            </>
          )}
      <Slider
        label={t('studio.opacity')}
        value={Math.round(selected.opacity * 100)}
        min={10}
        max={100}
        step={5}
        suffix="%"
        onChange={(v) => set({ opacity: v / 100 })}
        onCommit={commit}
      />

      <div className="prop-position">
        <CmField
          label={isHy ? 'Ձախից (սմ)' : 'From left (cm)'}
          value={selected.x / perCm}
          min={-200}
          onChange={(cm) => set({ x: cm * perCm })}
          onCommit={commit}
        />
        <CmField
          label={isHy ? 'Վերևից (սմ)' : 'From top (cm)'}
          value={selected.y / perCm}
          min={-200}
          onChange={(cm) => set({ y: cm * perCm })}
          onCommit={commit}
        />
      </div>
        </div>
      </details>
    </div>
  )
}

/* --------------------------------- Controls -------------------------------- */

function Slider({
  label,
  value,
  min,
  max,
  step,
  suffix,
  format,
  onChange,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  suffix?: string
  format?: (v: number) => string
  onChange: (value: number) => void
  onCommit: () => void
}) {
  return (
    <div className="field">
      <div className="field__label flex items-center justify-between">
        <span>{label}</span>
        <span className="numeric text-ink">
          {format ? format(value) : value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        // A drag is one undo step, recorded when the interaction ends.
        onPointerDown={onCommit}
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow')) onCommit()
        }}
        aria-label={label}
      />
    </div>
  )
}

/** Takes effect when the number is finished, so typing "30" does not pass through 3 cm. */
function CmField({ label, value, min = 0.5, max = 200, onChange, onCommit }: { label: string; value: number; min?: number; max?: number; onChange: (cm: number) => void; onCommit: () => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const done = () => {
    const number = parseFloat((typed ?? '').replace(',', '.'))
    const cm = Math.min(max, Math.max(min, number))
    if (!Number.isNaN(number) && Math.abs(cm - value) > 0.004) {
      onCommit()
      onChange(cm)
    }
    setTyped(null)
  }
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <input
        className="input numeric"
        inputMode="decimal"
        value={typed ?? String(Math.round(value * 10) / 10)}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => e.key === 'Enter' && done()}
      />
    </label>
  )
}

function ColorField({
  label,
  value,
  onChange,
  onCommit,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  onCommit: () => void
}) {
  const { isHy } = useI18n()
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="color-row">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            className="swatch"
            style={{ background: swatch }}
            aria-pressed={value.toLowerCase() === swatch}
            aria-label={SWATCH_NAME[swatch]?.[isHy ? 0 : 1] ?? swatch}
            title={SWATCH_NAME[swatch]?.[isHy ? 0 : 1]}
            onClick={() => {
              onCommit()
              onChange(swatch)
            }}
          />
        ))}
        <input
          type="color"
          className="color-input"
          value={value.startsWith('#') ? value : '#ffffff'}
          onFocus={onCommit}
          onPointerDown={onCommit}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
        />
      </div>
    </div>
  )
}
