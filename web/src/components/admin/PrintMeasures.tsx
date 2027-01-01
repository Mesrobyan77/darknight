import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { adminError } from '../../lib/adminError'
import { saveBlob } from '../../lib/exportFile'
import { useI18n } from '../../lib/i18n'
import { confirmDialog } from '../../store/confirm'
import { toast } from '../../store/toast'

const MEASURES = [
  ['garmentWidth', 'Հագուստի լայնք', 'Garment width'], ['garmentHeight', 'Հագուստի երկարություն', 'Garment length'], ['chestWidth', 'Կրծքի լայնք', 'Chest width'], ['shoulderWidth', 'Ուսերի լայնք', 'Shoulder width'],
  ['sleeveLength', 'Թևի երկարություն', 'Sleeve length'], ['sleeveWidth', 'Թևի լայնք', 'Sleeve width'], ['cuffCircumference', 'Թևի ծայրի շրջագիծ', 'Cuff circumference'], ['collarDepth', 'Օձիքի խորություն', 'Collar depth'],
  ['frontPrintWidth', 'Տպվող մաս դիմացից՝ լայնք', 'Front print width'], ['frontPrintHeight', 'Տպվող մաս դիմացից՝ բարձրություն', 'Front print height'],
  ['backPrintWidth', 'Տպվող մաս հետևից՝ լայնք', 'Back print width'], ['backPrintHeight', 'Տպվող մաս հետևից՝ բարձրություն', 'Back print height'],
  ['sleevePrintWidth', 'Տպվող մաս թևին՝ լայնք', 'Sleeve print width'], ['sleevePrintHeight', 'Տպվող մաս թևին՝ բարձրություն', 'Sleeve print height'],
  ['sidePrintWidth', 'Տպվող մաս կողքին՝ լայնք', 'Side print width'], ['sidePrintHeight', 'Տպվող մաս կողքին՝ բարձրություն', 'Side print height'],
  ['hoodPrintWidth', 'Տպվող մաս գլխարկին՝ լայնք', 'Hood print width'], ['hoodPrintHeight', 'Տպվող մաս գլխարկին՝ բարձրություն', 'Hood print height'],
] as const
type Measure = (typeof MEASURES)[number][0]
type Sizes = Record<string, Partial<Record<Measure, number>>>

const METHODS = [['DTF', 'DTF'], ['DTG', 'DTG'], ['SUBLIMATION', 'Սուբլիմացիա'], ['SCREEN', 'Շելկոգրաֆիա'], ['CUT_AND_SEW', 'Տպել կտորի վրա և կարել'], ['ALL_OVER', 'Ամբողջ մակերեսով']] as const

export interface Profile {
  version: number
  calibrated: boolean
  calibratedAt?: string
  calibratedBy?: string
  demonstration: boolean
  method: (typeof METHODS)[number][0]
  ppi: 150 | 200 | 300 | 600
  mirrored: boolean
  whiteUnderbase: boolean
  sidePanels: boolean
  maxWidthMm?: number
  maxHeightMm?: number
  sizes: Sizes
}

const ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL']

/** A garment's true measurements and how it is printed. Kept in millimetres whatever they are typed in. */
export default function PrintMeasures({ productId, slug, saved, sizes: sold }: { productId: string; slug: string; saved: Profile; sizes: string[] }) {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<Profile>(saved)
  const [unit, setUnit] = useState<'cm' | 'mm'>('cm')
  const [extra, setExtra] = useState('')
  // The boxes keep what was typed in them; this draws them anew when numbers come from elsewhere.
  const [drawn, setDrawn] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const per = unit === 'cm' ? 10 : 1

  const known = [...new Set([...ORDER, ...sold, ...Object.keys(form.sizes)])]
  const shown = known.filter((s) => !ORDER.includes(s) || sold.includes(s) || form.sizes[s])
  const [size, setSize] = useState(shown.includes('M') ? 'M' : (shown[0] ?? 'M'))

  // Numbers that changed have not been confirmed by anyone.
  const isMeasured = Object.values(form.sizes).some((m) => m.garmentWidth && m.garmentHeight)
  const edit = (patch: Partial<Profile>) => setForm((f) => ({ ...f, ...(patch.sizes ? { calibrated: false } : {}), ...patch }))
  /** What was typed, `undefined` for an emptied box, `null` for what is not a number: then the old one stays. */
  const read = (typed: string): number | undefined | null => {
    if (!typed) return undefined
    const value = Number(typed.replace(',', '.').replace(unit === 'cm' ? /\s*(սմ|cm)\.?$/i : /\s*(մմ|mm)\.?$/i, ''))
    return value > 0 ? value : null
  }
  const wrong = () => {
    setDrawn((n) => n + 1)
    toast.error(isHy ? 'Գրիր միայն թիվ, օրինակ՝ 52,5։ Հին թիվը մնաց։' : 'Type a number only, such as 52.5. The old number was kept.')
  }
  const setMeasure = (key: Measure, typed: string) => {
    const { [key]: old, ...rest } = form.sizes[size] ?? {}
    const value = read(typed)
    if (value === null) return wrong()
    const next = value && Math.round(value * per * 10) / 10
    if (next && next > 3000) {
      setDrawn((n) => n + 1)
      const label = MEASURES.find(([k]) => k === key)!
      return toast.error(isHy ? '«' + label[1] + '». 300 սմ-ից մեծ չի լինում։ Հին թիվը մնաց։' : label[2] + ': no more than 300 cm. The old number was kept.')
    }
    if (next !== old) edit({ sizes: { ...form.sizes, [size]: next ? { ...rest, [key]: next } : rest } })
  }

  const save = useMutation({
    mutationFn: () => {
      const { version: _v, calibratedAt: _a, calibratedBy: _b, ...body } = form
      return api.put('/admin/products/' + productId + '/production', body)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'product'] })
      toast.success(isHy ? 'Չափերը պահպանվեցին' : 'Measurements saved')
    },
    onError: (error) => toast.error(adminError(error, isHy)),
  })

  const exportCsv = () => {
    const rows = [['size', ...MEASURES.map(([k]) => k + '_mm')], ...Object.entries(form.sizes).map(([s, m]) => [s, ...MEASURES.map(([k]) => m[k] ?? '')])]
    saveBlob(new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv' }), slug + '-measurements.csv')
  }
  const exportJson = () => saveBlob(new Blob([JSON.stringify({ unit: 'mm', demonstration: form.demonstration, sizes: form.sizes }, null, 2)], { type: 'application/json' }), slug + '-measurements.json')

  const load = async (picked: File) => {
    try {
      const sizes = readSizes(await picked.text(), picked.name.toLowerCase().endsWith('.json'))
      if (!Object.keys(sizes).length) throw new Error()
      edit({ sizes: { ...form.sizes, ...sizes } })
      setDrawn((n) => n + 1)
      toast.success((isHy ? 'Կարդացվեց՝ ' : 'Read: ') + Object.keys(sizes).join(', ') + (isHy ? '։ Ստուգիր և պահպանիր։' : '. Check and save.'))
    } catch {
      toast.error(isHy ? 'Այս ֆայլը չկարդացվեց։ Ներբեռնիր օրինակը և լրացրու այն։' : 'This file could not be read. Download the table here and fill it in.')
    }
  }

  const status = form.demonstration
    ? [isHy ? 'Փորձնական թվեր' : 'Demonstration numbers', 'badge--warn']
    : form.calibrated
      ? [isHy ? 'Հաստատված է' : 'Confirmed', 'badge--ok']
      : [isHy ? 'Հաստատված չէ' : 'Not confirmed', 'badge--warn']

  return (
    <section className="chart-card" data-testid="print-measures">
      <div className="chart-card__head">
        <h2 className="chart-card__title">{isHy ? 'Տպագրության չափեր' : 'Print measurements'}</h2>
        <span className={'badge ' + status[1]}>{status[0]}</span>
        <button type="button" className="btn btn--primary btn--sm ml-auto" data-testid="measures-save" disabled={save.isPending} data-busy={save.isPending} onClick={() => save.mutate()}>
          {isHy ? 'Պահպանել' : 'Save'}
        </button>
      </div>
      <div className="chart-card__body grid grid-cols-[minmax(0,1fr)] gap-4">
        <p className="field__hint">
          {isHy
            ? 'Չափիր իրական հագուստը՝ փռած սեղանին։ Ինչը չգիտես, թող դատարկ, մի գուշակիր։ Արդեն արված պատվերները պահում են իրենց հին չափերը։'
            : 'Measure the real garment laid flat. Leave empty what you do not know; do not guess. Orders already placed keep the numbers they were made with.'}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {shown.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={s === size} onClick={() => setSize(s)}>
              {s}{Object.keys(form.sizes[s] ?? {}).length > 0 && ' ✓'}
            </button>
          ))}
          <input className="input w-28" placeholder={isHy ? 'Ուրիշ չափս' : 'Other size'} value={extra} maxLength={12} onChange={(e) => setExtra(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !extra.trim()) return
              edit({ sizes: { ...form.sizes, [extra.trim()]: {} } })
              setSize(extra.trim())
              setExtra('')
            }}
          />
          <span className="segmented ml-auto">
            {(['cm', 'mm'] as const).map((u) => (
              <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}>{isHy ? { cm: 'սմ', mm: 'մմ' }[u] : u}</button>
            ))}
          </span>
        </div>

        <div className="measure-grid">
          {MEASURES.map(([key, hy, en]) => (
            <label key={key + size + unit + drawn} className="field">
              <span className="field__label">{isHy ? hy : en}</span>
              <input className="input numeric" inputMode="decimal" data-testid={'measure-' + key} defaultValue={form.sizes[size]?.[key] !== undefined ? form.sizes[size]![key]! / per : ''} onBlur={(e) => setMeasure(key, e.target.value.trim())} />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            className="select w-auto"
            value=""
            aria-label={isHy ? 'Պատճենել ուրիշ չափսից' : 'Copy from another size'}
            onChange={(e) => {
              const from = form.sizes[e.target.value]
              if (from) edit({ sizes: { ...form.sizes, [size]: { ...from } } })
              setDrawn((n) => n + 1)
            }}
          >
            <option value="">{(isHy ? 'Պատճենել ' : 'Copy into ') + size + (isHy ? '-ի մեջ...' : ' from...')}</option>
            {Object.keys(form.sizes).filter((s) => s !== size).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button type="button" className="btn btn--ghost btn--sm" onClick={exportCsv}>CSV</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={exportJson}>JSON</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => file.current?.click()}>{isHy ? 'Բեռնել ֆայլից' : 'Read from a file'}</button>
          <input ref={file} type="file" accept=".csv,.json,text/csv,application/json" hidden onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (picked) void load(picked)
          }} />
        </div>

        <div className="field-grid field-grid--3">
          <label className="field">
            <span className="field__label">{isHy ? 'Տպելու ձև' : 'Print method'}</span>
            <select className="select" value={form.method} onChange={(e) => edit({ method: e.target.value as Profile['method'] })}>
              {METHODS.map(([m, hy]) => <option key={m} value={m}>{isHy ? hy : m.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">{isHy ? 'Ֆայլի խտություն (PPI)' : 'File resolution (PPI)'}</span>
            <select className="select" value={form.ppi} onChange={(e) => edit({ ppi: Number(e.target.value) as Profile['ppi'] })}>
              {[150, 200, 300, 600].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          {([['maxWidthMm', 'Տպիչի ամենամեծ լայնքը', 'Widest the printer takes'], ['maxHeightMm', 'Տպիչի ամենամեծ երկարությունը', 'Longest the printer takes']] as const).map(([key, hy, en]) => (
            <label key={key + unit + drawn} className="field">
              <span className="field__label">{isHy ? hy : en}</span>
              <input className="input numeric" inputMode="decimal" defaultValue={form[key] ? form[key]! / per : ''} onBlur={(e) => {
                const value = read(e.target.value.trim())
                if (value === null) return wrong()
                edit({ [key]: value && value * per })
              }} />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap gap-4">
          {([
            ['mirrored', 'Ֆայլերը շրջել հայելու պես', 'Mirror the files'], ['whiteUnderbase', 'Պետք է սպիտակ տակդիր շերտ', 'Needs a white underbase'], ['sidePanels', 'Կողքերը առանձին կտորներ են', 'Has separate side panels'],
            ['demonstration', 'Սրանք փորձնական թվեր են', 'These are demonstration numbers'],
          ] as const).map(([key, hy, en]) => (
            <label key={key} className="check">
              <input type="checkbox" data-testid={'profile-' + key} checked={form[key]} onChange={(e) => edit({ [key]: e.target.checked, ...(key === 'demonstration' && e.target.checked ? { calibrated: false } : {}) })} />
              <span>{isHy ? hy : en}</span>
            </label>
          ))}
          <label className="check">
            <input
              type="checkbox"
              data-testid="profile-calibrated"
              checked={form.calibrated}
              disabled={form.demonstration}
              onChange={async (e) => {
                if (!e.target.checked) return edit({ calibrated: false })
                if (!isMeasured) return toast.error(isHy ? 'Դեռ ոչ մի չափ լրացված չէ։ Գրիր գոնե մեկ չափսի լայնքն ու երկարությունը։' : 'Nothing is measured yet: fill in at least the width and the length of one size.')
                const sure = await confirmDialog({
                  title: isHy ? 'Չափե՞լ ես իրական հագուստը' : 'Have you measured the real garment?',
                  message: isHy ? 'Հաստատիր միայն այն ժամանակ, երբ փորձնական նկար ես տպել և տեղն ու չափը համընկել են։' : 'Confirm only after a test print whose place and size were right.',
                  confirmLabel: isHy ? 'Այո, չափել եմ' : 'Yes, I have',
                })
                if (sure) edit({ calibrated: true })
              }}
            />
            <span>{isHy ? 'Չափերը ստուգված են իրական հագուստով' : 'Checked against a real garment'}</span>
          </label>
        </div>
      </div>
    </section>
  )
}

/** The table this screen gives out, or the same in JSON. Columns may say _mm or _cm. */
function readSizes(text: string, json: boolean): Sizes {
  const keys = new Set<string>(MEASURES.map(([k]) => k))
  const out: Sizes = {}
  const put = (size: string, key: string, value: unknown, per: number) => {
    const n = Number(String(value).replace(',', '.'))
    if (size && keys.has(key) && String(value).trim() !== '' && n > 0 && n * per <= 3000) (out[size] ??= {})[key as Measure] = Math.round(n * per * 10) / 10
  }
  if (json) {
    const data = JSON.parse(text) as { unit?: string; sizes: Record<string, Record<string, unknown>> }
    for (const [size, row] of Object.entries(data.sizes)) for (const [key, value] of Object.entries(row)) put(size.trim().toUpperCase(), key, value, data.unit === 'cm' ? 10 : 1)
    return out
  }
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  // Excel in many languages writes semicolons.
  const mark = lines[0].includes(';') ? ';' : ','
  const head = lines[0].split(mark).map((h) => h.trim())
  for (const row of lines.slice(1)) {
    const cells = row.split(mark).map((c) => c.trim())
    head.forEach((h, i) => i > 0 && put(cells[0].toUpperCase(), h.replace(/_(mm|cm)$/, ''), cells[i] ?? '', h.endsWith('_cm') ? 10 : 1))
  }
  return out
}
