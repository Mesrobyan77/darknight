import type { ReactNode } from 'react'
import { useI18n } from '../../lib/i18n'
import { confirmDialog } from '../../store/confirm'
import type { L } from '../../pages/admin/Content'

export const emptyL = (): L => ({ hy: '', en: '' })

/** One text field in both languages. */
export function LField({ label, value, onChange, rows }: { label: string; value: L; onChange: (v: L) => void; rows?: number }) {
  const Tag = rows ? 'textarea' : 'input'
  return (
    <div className="field-grid field-grid--2">
      {(['hy', 'en'] as const).map((lang) => (
        <label key={lang} className="field">
          <span className="field__label">{label} ({lang.toUpperCase()})</span>
          <Tag
            className={rows ? 'textarea' : 'input'}
            rows={rows}
            lang={lang}
            value={value[lang]}
            onChange={(e) => onChange({ ...value, [lang]: e.target.value })}
          />
        </label>
      ))}
    </div>
  )
}

export function Text({ label, value, onChange, onDone }: { label: string; value: string; onChange: (v: string) => void; onDone?: (v: string) => void }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} onBlur={(e) => onDone?.(e.target.value)} />
    </label>
  )
}

export function move<T>(list: T[], index: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(to, 0, item)
  return next
}

export function Row({ children, onRemove, onUp, onDown, name, first, last }: { children: ReactNode; onRemove: () => void; onUp: () => void; onDown: () => void; name: string; first?: boolean; last?: boolean }) {
  const { isHy } = useI18n()
  return (
    <div className="grid gap-3 border-b border-line-faint pb-4 last:border-0" data-testid={name}>
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn btn--sm" disabled={first} onClick={onUp} aria-label={isHy ? 'Տեղափոխել վերև' : 'Move up'}>↑</button>
        <button type="button" className="btn btn--sm" disabled={last} onClick={onDown} aria-label={isHy ? 'Տեղափոխել ներքև' : 'Move down'}>↓</button>
        <button type="button" className="btn btn--sm" onClick={async () => {
          const sure = await confirmDialog({
            title: isHy ? 'Ջնջե՞լ սա' : 'Remove this?',
            message: isHy ? 'Կայքից կանհետանա, երբ սեղմես «Պահպանել ամեն ինչ»։' : 'It leaves the site when you press “Save all”.',
            confirmLabel: isHy ? 'Ջնջել' : 'Remove',
            danger: true,
          })
          if (sure) onRemove()
        }}>{isHy ? 'Ջնջել' : 'REMOVE'}</button>
      </div>
      {children}
    </div>
  )
}


export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  )
}

export function Card({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="chart-card">
      <div className="chart-card__head">
        <h2 className="chart-card__title">{title}</h2>
        {action}
      </div>
      <div className="chart-card__body grid gap-5">
        {hint && <p className="field__hint">{hint}</p>}
        {children}
      </div>
    </section>
  )
}
