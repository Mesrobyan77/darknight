import { useRef, useState } from 'react'
import { ApiError } from '../../lib/api'
import { PHOTOS, sendPicture } from '../../lib/picture'
import { useI18n } from '../../lib/i18n'
import { toast } from '../../store/toast'

/** Image picker for the admin: shows the current photo, uploads a replacement. */
export default function ImageField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string
  value: string
  onChange: (url: string) => void
  hint?: string
}) {
  const { isHy } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const result = await sendPicture<{ url: string }>('/admin/media', file)
      onChange(result.url)
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : isHy ? 'Նկարը չբեռնվեց։ Փորձիր նորից։' : 'The picture was not uploaded. Try again.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="flex items-center gap-3">
        <div
          style={{ width: 72, height: 84, borderRadius: 8, overflow: 'hidden', background: 'var(--surface-2, #eee)', flex: 'none' }}
        >
          {value && <img src={value} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
        </div>
        <div className="grid gap-2" style={{ flex: 1 }}>
          <input
            className="input"
            value={value}
            placeholder="/uploads/… or https://…"
            aria-label={label + ' URL'}
            onChange={(e) => onChange(e.target.value)}
          />
          <div className="flex gap-2">
            <button type="button" className="btn btn--sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? '…' : isHy ? 'Բեռնել նկար' : 'Upload'}
            </button>
            {value && (
              <button type="button" className="btn btn--sm" onClick={() => onChange('')}>
                {isHy ? 'Հեռացնել' : 'REMOVE'}
              </button>
            )}
            <input
              ref={input}
              type="file"
              accept={PHOTOS}
              hidden
              data-testid="image-file"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </div>
        </div>
      </div>
      {hint && <span className="field__hint">{hint}</span>}
    </div>
  )
}
