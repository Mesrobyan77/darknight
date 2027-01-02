import { Suspense, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, getAccessToken, refreshSession } from '../../lib/api'
import { regionLabel } from '../../lib/adminLabels'
import { adminError } from '../../lib/adminError'
import { saveFile } from '../../lib/exportFile'
import { formatBytes, formatDateTime } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import { page } from '../../lib/page'
import { confirmDialog } from '../../store/confirm'
import { toast } from '../../store/toast'
import { IconAlert, IconCheck, IconDownload, IconEye, IconRotate, IconSparkle } from '../ui/Icons'

// The 3D view brings its own library, so it is fetched only when asked for.
const Garment3D = page(() => import('../customizer/Garment3D'))

type Status = 'GREEN' | 'YELLOW' | 'RED'
interface Finding { code: string; severity: 'ERROR' | 'CRITICAL' | 'WARNING' | 'INFO'; region?: string; hy: string; en: string; actual?: string; expected?: string; fixHy?: string; fixEn?: string }
interface PictureQuality {
  objectId: string; assetId: string; widthMm: number; heightMm: number
  originalPx: { width: number; height: number }; originalPpi: { x: number; y: number }; requiredPx: { width: number; height: number }
  enhanced?: { width: number; height: number; factor: number }
  level: 'EXCELLENT' | 'GOOD' | 'ACCEPTABLE' | 'LOW' | 'CRITICAL'
}
interface Region {
  id: string; name: string; region: string; side: 'FRONT' | 'BACK'; widthMm: number; heightMm: number; widthPx: number; heightPx: number; outputPpi: number
  content: 'raster' | 'vector' | 'mixed'; pictures: PictureQuality[]; status: Status; findings: Finding[]
}
interface Item {
  id: string; index: number; name: string; nameHy: string; color: string; colorHy: string; colorHex: string; size: string; quantity: number
  enhanced: Array<{ assetId: string; factor: number; width: number; height: number; use: boolean }>
  report: { status: Status; found: Status; approved?: { at: string; by: string }; calibrated: boolean; profile: { method: string; demonstration: boolean }; regions: Region[]; findings: Finding[] }
}
interface Package {
  id: string; version: number; status: 'QUEUED' | 'BUILDING' | 'READY' | 'FAILED' | 'CANCELLED'; progress: { done: number; total: number; step: string }; printStatus?: Status
  fileName?: string; size?: number; checksum?: string; fileCount: number; error?: string; contents: 'ALL' | 'PNG' | 'PDF' | 'SVG'; gang: boolean; notOnFilm: Array<{ item: number; region: string; side: string }>; createdAt: string; by: string; here: boolean
}
interface Center { orderNumber: string; items: Item[]; packages: Package[] }

const LEVEL = {
  EXCELLENT: ['Գերազանց որակ', 'Excellent quality', 'ok'], GOOD: ['Լավ որակ', 'Good quality', 'ok'], ACCEPTABLE: ['Բավարար որակ', 'Acceptable quality', 'warn'],
  LOW: ['Ցածր որակ', 'Low quality', 'warn'], CRITICAL: ['Շատ ցածր որակ', 'Very low quality', 'danger'],
} as const
const STATUS = { GREEN: ['Պատրաստ է տպագրության', 'Ready for printing', 'ok'], YELLOW: ['Պահանջվում է ստուգում', 'Review required', 'warn'], RED: ['Սխալներ են հայտնաբերվել', 'Errors found', 'danger'] } as const
const STEP: Record<string, [string, string]> = {
  CHECK: ['Ստուգում ենք', 'Checking'], PNG: ['Պատրաստում ենք PNG ֆայլերը', 'Making the PNG files'], TIFF: ['Պատրաստում ենք TIFF ֆայլերը', 'Making the TIFF files'], PDF: ['Պատրաստում ենք PDF ֆայլերը', 'Making the PDF files'],
  SVG: ['Պատրաստում ենք գծային ֆայլերը', 'Making the vector files'], ORIGINALS: ['Հավաքում ենք սկզբնական նկարները', 'Collecting the original pictures'], PREVIEW: ['Պատրաստում ենք տեսքը', 'Drawing the previews'],
  GANG: ['Դասավորում ենք ժապավենին', 'Laying out the film'], PAPERS: ['Գրում ենք հրահանգները', 'Writing the papers'], ZIP: ['Փաթեթավորում ենք', 'Packing'],
}
const cm = (mm: number) => (Math.round(mm) / 10).toLocaleString('hy-AM')
const live = (p?: Package) => p?.status === 'QUEUED' || p?.status === 'BUILDING'

/** What may be typed for the film, in centimetres. */
const FILM = [
  ['filmMm', 'Ժապավենի լայնքը (սմ)', 'Film width (cm)', 10, 200], ['maxLengthMm', 'Ամենաերկարը (սմ)', 'Longest (cm)', 10, 2000],
  ['gapMm', 'Նկարների արանքը (սմ)', 'Gap between prints (cm)', 0, 10], ['marginMm', 'Եզրից (սմ)', 'Margin (cm)', 0, 4],
] as const

/** Pictures only staff may open: an <img> cannot carry the sign-in, so they are fetched with it. */
export function usePrivatePicture(path: string): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let made: string | undefined
    let gone = false
    void (async () => {
      const ask = () => fetch('/api' + path, { credentials: 'include', headers: { Authorization: 'Bearer ' + getAccessToken() } })
      let res = await ask()
      if (res.status === 401 && (await refreshSession())) res = await ask()
      if (!res.ok || gone) return
      made = URL.createObjectURL(await res.blob())
      setUrl(made)
    })().catch(() => undefined)
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [path])
  return url
}

function Thumb({ path, alt }: { path: string; alt: string }) {
  const url = usePrivatePicture(path)
  return <span className="print-region__art">{url && <img src={url} alt={alt} />}</span>
}

export default function PrintCenter({ orderId }: { orderId: string }) {
  const { isHy, locale } = useI18n()
  const say = (pair: readonly [string, string, ...unknown[]]) => pair[isHy ? 0 : 1]
  const queryClient = useQueryClient()
  const key = ['print-center', orderId]
  const [film, setFilm] = useState({ on: false, rotate: true })
  // In centimetres, as typed.
  const [filmCm, setFilmCm] = useState({ filmMm: '56', maxLengthMm: '500', gapMm: '1', marginMm: '0.5' })
  const [tiff, setTiff] = useState(false)
  // Pressing the button is asking for the file: it is saved by itself once it is made.
  const [waiting, setWaiting] = useState<string>()

  const query = useQuery({
    queryKey: key,
    queryFn: () => api.get<Center>('/admin/print/orders/' + orderId),
    staleTime: 30_000,
  })
  const newest = query.data?.packages[0]
  const watched = useQuery({
    queryKey: ['print-package', newest?.id],
    queryFn: () => api.get<{ package: Package }>('/admin/print/packages/' + newest!.id),
    enabled: live(newest),
    refetchInterval: (q) => (live(q.state.data?.package ?? newest) ? 1000 : false),
  })
  const current = watched.data?.package.id === newest?.id ? (watched.data?.package ?? newest) : newest

  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const failed = (error: unknown) => toast.error(adminError(error, isHy))

  const save = async (p: Package) => {
    try {
      await saveFile('/admin/print/packages/' + p.id + '/download', p.fileName!)
    } catch (error) {
      toast.error((isHy ? 'Ներբեռնումը ձախողվեց։ ' : '') + (error as Error).message)
    }
  }

  useEffect(() => {
    if (!current || live(current)) return
    if (live(newest)) void refresh()
    if (waiting !== current.id) return
    setWaiting(undefined)
    if (current.status === 'READY') void save(current)
    if (current.status === 'FAILED') toast.error((isHy ? 'Փաթեթը չստացվեց։ ' : 'The package could not be made. ') + (current.error ?? ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, current?.status])

  const gang = { ...(Object.fromEntries(Object.entries(filmCm).map(([k, v]) => [k, v.trim() ? Math.round(Number(v.replace(',', '.')) * 100) / 10 : NaN])) as Record<keyof typeof filmCm, number>), rotate: film.rotate }
  const wrongFilm = FILM.find(([field, , , least, most]) => !(gang[field] >= least * 10 && gang[field] <= most * 10))
  const room = { w: gang.filmMm - 2 * gang.marginMm, h: gang.maxLengthMm - 2 * gang.marginMm }
  /** Prints that fit the film neither way round: they would be left out. */
  const tooWide = !film.on || wrongFilm ? [] : (query.data?.items ?? []).flatMap((item) =>
    item.report.regions.filter((r) => !(r.widthMm <= room.w + 0.01 && r.heightMm <= room.h + 0.01) && !(gang.rotate && r.heightMm <= room.w + 0.01 && r.widthMm <= room.h + 0.01)).map((r) => ({ item: item.index + 1, region: r.region, side: r.side })))
  const listed = (left: Package['notOnFilm']) => left.map((l) => l.item + '. ' + regionLabel(l.region, isHy)).join(', ')

  const make = useMutation({
    mutationFn: (contents: Package['contents']) => {
      return api.post<{ package: Package }>('/admin/print/orders/' + orderId + '/packages', { contents, tiff: contents === 'ALL' && tiff, ...(film.on && contents === 'ALL' ? { gang } : {}) })
    },
    onSuccess: (r) => {
      setWaiting(r.package.id)
      void refresh()
    },
    onError: failed,
  })
  const cancel = useMutation({ mutationFn: (id: string) => api.post('/admin/print/packages/' + id + '/cancel'), onError: failed })

  if (query.isLoading) return <section className="chart-card"><p className="chart-card__body meta">{isHy ? 'Ստուգում ենք տպագրությունը...' : 'Checking the prints...'}</p></section>
  if (query.isError)
    return (
      <section className="chart-card">
        <p className="chart-card__body meta">
          {isHy ? 'Տպագրության կենտրոնը չբացվեց։ ' : 'The print centre could not be opened. '}
          <button type="button" className="link" onClick={() => void query.refetch()}>{isHy ? 'Փորձել նորից' : 'Try again'}</button>
        </p>
      </section>
    )
  const { items, packages } = query.data!
  if (!items.length) return null

  const busy = live(current) || make.isPending
  const worst: Status = items.some((i) => i.report.status === 'RED') ? 'RED' : items.some((i) => i.report.status === 'YELLOW') ? 'YELLOW' : 'GREEN'
  const percent = current ? Math.round((current.progress.done / Math.max(1, current.progress.total)) * 100) : 0

  return (
    <section className="chart-card" data-testid="print-center">
      <div className="chart-card__head">
        <h2 className="chart-card__title">{isHy ? 'Տպագրության կենտրոն' : 'Print centre'}</h2>
        <span className={'badge badge--' + STATUS[worst][2]} data-testid="print-status" data-status={worst}>{say(STATUS[worst])}</span>
      </div>
      <div className="chart-card__body grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="print-center__bar">
          <button type="button" className="btn btn--primary" data-testid="package-make" disabled={busy || (film.on && Boolean(wrongFilm))} data-busy={busy} onClick={() => make.mutate('ALL')}>
            <IconDownload size={16} />
            {isHy ? 'Ներբեռնել տպագրության փաթեթը (ZIP)' : 'Download Production ZIP'}
          </button>
          {(['PNG', 'PDF', 'SVG'] as const).map((format) => (
            <button key={format} type="button" className="btn btn--ghost btn--sm" disabled={busy || (format === 'SVG' && items.every((i) => i.report.regions.every((r) => r.content === 'raster')))} onClick={() => make.mutate(format)}>
              {isHy ? 'Բոլոր ' + format + '-ները' : 'All ' + format}
            </button>
          ))}
          <button type="button" className="btn btn--ghost btn--sm" data-testid="prints-check" disabled={query.isFetching} data-busy={query.isFetching} onClick={async () => {
            const { data } = await query.refetch()
            if (!data) return toast.error(isHy ? 'Չստացվեց ստուգել։ Նորից փորձիր։' : 'The check did not work. Try again.')
            const all = data.items.map((i) => i.report.status)
            toast.success((isHy ? 'Ստուգվեց։ ' : 'Checked. ') + say(STATUS[all.includes('RED') ? 'RED' : all.includes('YELLOW') ? 'YELLOW' : 'GREEN']))
          }}>
            <IconCheck size={14} />
            {isHy ? 'Ստուգել տպագրությունը' : 'Check the prints'}
          </button>
        </div>

        {current && live(current) && (
          <div className="print-center__progress" role="status" data-testid="package-progress">
            <span className="job__meter"><span style={{ width: percent + '%', background: 'var(--ok)' }} /></span>
            <span>{current.status === 'QUEUED' ? (isHy ? 'Հերթում է' : 'Waiting') : say(STEP[current.progress.step] ?? ['Պատրաստում ենք', 'Making it'])} · {percent}%</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => cancel.mutate(current.id)}>{isHy ? 'Չեղարկել' : 'Cancel'}</button>
          </div>
        )}

        <details className="print-center__more">
          <summary>{isHy ? 'Լրացուցիչ՝ TIFF, դասավորում ժապավենի վրա' : 'More: TIFF, layout on film'}</summary>
          <div className="grid gap-3 pt-3">
            <label className="check"><input type="checkbox" checked={tiff} onChange={(e) => setTiff(e.target.checked)} /><span>{isHy ? 'Ավելացնել նաև TIFF ֆայլեր' : 'Add TIFF files too'}</span></label>
            <label className="check"><input type="checkbox" data-testid="film-on" checked={film.on} onChange={(e) => setFilm({ ...film, on: e.target.checked })} /><span>{isHy ? 'Բոլոր նկարները դասավորել մեկ ժապավենի վրա (DTF)' : 'Lay all prints out on one film (DTF)'}</span></label>
            {film.on && (
              <div className="field-grid field-grid--3">
                {FILM.map(([field, hy, en, least, most]) => (
                  <label key={field} className="field">
                    <span className="field__label">{isHy ? hy : en}</span>
                    <input inputMode="decimal" className="input numeric" data-testid={'film-' + field} aria-invalid={wrongFilm?.[0] === field} value={filmCm[field]} onChange={(e) => setFilmCm({ ...filmCm, [field]: e.target.value })} />
                    {wrongFilm?.[0] === field && <span className="field__error">{isHy ? 'Գրիր թիվ՝ ' + least + '-ից ' + most + ' սմ' : 'A number from ' + least + ' to ' + most + ' cm'}</span>}
                  </label>
                ))}
                <label className="check"><input type="checkbox" checked={film.rotate} onChange={(e) => setFilm({ ...film, rotate: e.target.checked })} /><span>{isHy ? 'Կարելի է պտտել' : 'Prints may be turned'}</span></label>
              </div>
            )}
            {tooWide.length > 0 && (
              <p className="notice notice--warn" role="status" data-testid="film-too-narrow">
                <IconAlert size={14} />
                <span>{isHy ? 'Այս ժապավենին չեն տեղավորվում և դուրս կմնան՝ ' : 'These do not fit this film and will be left out: '}<strong>{listed(tooWide)}</strong></span>
              </p>
            )}
          </div>
        </details>

        {items.map((item) => <PrintItem key={item.id} item={item} refresh={refresh} />)}

        {packages.length > 0 && (
          <div className="grid gap-2">
            <h3 className="kpi__label">{isHy ? 'Պատրաստված փաթեթներ' : 'Packages made'}</h3>
            {packages.map((row) => {
              const p = row.id === current?.id ? current : row
              return (
                <div key={p.id} className="export-row" data-testid="package-row">
                  <span className="export-row__format">v{p.version}</span>
                  <span className="export-row__meta">
                    {p.fileName ?? (p.status === 'FAILED' ? p.error : '')} {p.size ? '· ' + formatBytes(p.size) + ' · ' + p.fileCount + (isHy ? ' ֆայլ' : ' files') : ''} · {formatDateTime(p.createdAt, locale)}
                  </span>
                  {p.status === 'READY' && p.printStatus && <span className={'badge badge--' + STATUS[p.printStatus][2]}>{say(STATUS[p.printStatus])}</span>}
                  {p.status === 'FAILED' && <span className="badge badge--danger">{isHy ? 'Չստացվեց' : 'Failed'}</span>}
                  {p.status === 'CANCELLED' && <span className="badge">{isHy ? 'Չեղարկված' : 'Cancelled'}</span>}
                  {p.status === 'READY' && p.notOnFilm.length > 0 && (
                    <span className="export-row__notice" data-testid="not-on-film"><IconAlert size={13} />{isHy ? 'Ժապավենի վրա չկան (չտեղավորվեցին)՝ ' : 'Not on the film (did not fit): '}{listed(p.notOnFilm)}</span>
                  )}
                  {p.here ? (
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => void save(p)}><IconDownload size={14} />{isHy ? 'Ներբեռնել' : 'Download'}</button>
                  ) : !live(p) && (
                    <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => make.mutate(p.contents)}><IconRotate size={14} />{isHy ? 'Վերագեներացնել ֆայլերը' : 'Make the files again'}</button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function PrintItem({ item, refresh }: { item: Item; refresh: () => Promise<unknown> }) {
  const { isHy } = useI18n()
  const say = (pair: readonly [string, string, ...unknown[]]) => pair[isHy ? 0 : 1]
  const [three, setThree] = useState(false)
  const { report } = item
  const failed = (error: unknown) => toast.error(adminError(error, isHy))

  const approve = useMutation({
    mutationFn: (approved: boolean) => api.post('/admin/print/items/' + item.id + '/approve', { approved }),
    onSuccess: () => void refresh(),
    onError: failed,
  })
  const enhance = useMutation({
    mutationFn: ({ assetId, factor }: { assetId: string; factor: 2 | 4 }) => api.post('/admin/print/items/' + item.id + '/enhance', { assetId, factor }),
    onSuccess: () => void refresh(),
    onError: failed,
  })
  const choose = useMutation({
    mutationFn: (body: { assetId: string; factor: number | null }) => api.patch('/admin/print/items/' + item.id + '/enhance', body),
    onSuccess: () => void refresh(),
    onError: failed,
  })
  const [compare, setCompare] = useState<string>()

  const open = [...report.findings, ...report.regions.flatMap((r) => r.findings)].filter((f) => f.severity !== 'INFO')

  return (
    <article className="print-item" data-testid="print-item">
      <header className="print-item__head">
        <span className="swatch pointer-events-none" style={{ background: item.colorHex }} aria-hidden="true" />
        <strong>{item.index + 1}. {isHy ? item.nameHy : item.name} · {isHy ? item.colorHy : item.color} · {item.size} · × {item.quantity}</strong>
        <span className={'badge badge--' + STATUS[report.status][2]}>{say(STATUS[report.status])}</span>
        <button type="button" className="btn btn--ghost btn--sm" aria-pressed={three} onClick={() => setThree(!three)}><IconEye size={14} />{three ? (isHy ? 'Փակել 3D-ն' : 'Close 3D') : isHy ? 'Դիտել 3D' : 'View in 3D'}</button>
      </header>

      {three && <Three itemId={item.id} />}

      <Findings list={report.findings} />

      <div className="print-item__regions">
        {report.regions.map((r) => (
          <section key={r.id} className="print-region" data-testid={'region-' + r.id}>
            <Thumb path={'/admin/print/items/' + item.id + '/regions/' + r.id + '/thumb?v=' + item.enhanced.filter((e) => e.use).length} alt={regionLabel(r.region, isHy)} />
            <div className="print-region__body">
              <h4 className="print-region__name">
                {regionLabel(r.region, isHy)}
                {r.name.endsWith('-HALF') && (r.side === 'BACK' ? (isHy ? ', հետևի կեսը' : ', back half') : isHy ? ', դիմացի կեսը' : ', front half')}
              </h4>
              <p className="print-region__size">{cm(r.widthMm)} × {cm(r.heightMm)} {isHy ? 'սմ' : 'cm'}</p>
              <p className="meta">{r.widthPx} × {r.heightPx} px · {r.outputPpi} PPI{r.content === 'vector' && (isHy ? ' · գծային, չի մշուշոտվում' : ' · vector, stays sharp')}</p>

              {r.pictures.map((p) => {
                const own = Math.round(Math.min(p.originalPpi.x, p.originalPpi.y))
                const copies = item.enhanced.filter((e) => e.assetId === p.assetId)
                return (
                  <div key={p.objectId} className="print-region__picture">
                    <span className={'badge badge--' + LEVEL[p.level][2]}>{say(LEVEL[p.level])}</span>
                    <span className="meta">
                      {isHy ? 'նկարը՝ ' : 'picture: '}{p.originalPx.width} × {p.originalPx.height} px, {own} PPI · {isHy ? 'պետք է՝ ' : 'needs: '}{p.requiredPx.width} × {p.requiredPx.height} px
                    </span>
                    {(p.level === 'LOW' || p.level === 'CRITICAL' || p.level === 'ACCEPTABLE' || copies.length > 0) && (
                      <span className="print-region__enhance">
                        {([2, 4] as const).map((factor) => {
                          const made = copies.find((e) => e.factor === factor)
                          const tooLarge = p.originalPx.width * p.originalPx.height * factor * factor > 17_000_000
                          return !tooLarge && (
                            <button key={factor} type="button" className="chip" aria-pressed={Boolean(made?.use)} disabled={enhance.isPending || choose.isPending} onClick={() => (made ? choose.mutate({ assetId: p.assetId, factor: made.use ? null : factor }) : enhance.mutate({ assetId: p.assetId, factor }))}>
                              <IconSparkle size={12} />{isHy ? 'Մեծացնել ' : 'Enlarge '}{factor}×
                            </button>
                          )
                        })}
                        {copies.some((e) => e.use) && <button type="button" className="link meta" onClick={() => choose.mutate({ assetId: p.assetId, factor: null })}>{isHy ? 'Վերադարձնել սկզբնականը' : 'Back to the original'}</button>}
                        {copies.length > 0 && <button type="button" className="link meta" onClick={() => setCompare(compare === p.assetId ? undefined : p.assetId)}>{isHy ? 'Համեմատել' : 'Compare'}</button>}
                        <span className="meta">{isHy ? 'Հարթեցնում է պիքսելները, նոր մանրամասն չի ավելացնում։' : 'Smooths the pixels; adds no new detail.'}</span>
                      </span>
                    )}
                    {compare === p.assetId && copies.length > 0 && (
                      <span className="print-region__compare">
                        {(['before', 'after'] as const).map((which) => (
                          <figure key={which}>
                            <Thumb path={'/admin/print/items/' + item.id + '/enhance/' + p.assetId + '?which=' + which} alt="" />
                            <figcaption className="meta">{which === 'before' ? (isHy ? 'Սկզբնական' : 'Original') : isHy ? 'Մեծացրած' : 'Enlarged'}</figcaption>
                          </figure>
                        ))}
                      </span>
                    )}
                  </div>
                )
              })}

              <Findings list={r.findings.filter((f) => f.code !== 'SOURCE_PPI')} />

              <div className="flex flex-wrap gap-2">
                {(['PNG', 'PDF', 'SVG'] as const).filter((f) => f !== 'SVG' || r.content !== 'raster').map((format) => (
                  <RegionButton key={format} itemId={item.id} region={r} format={format} />
                ))}
              </div>
            </div>
          </section>
        ))}
      </div>

      {report.approved ? (
        <p className="notice notice--info">
          <IconCheck size={14} /> {isHy ? 'Հաստատել է ' : 'Approved by '}{report.approved.by}{' '}
          <button type="button" className="link" onClick={() => approve.mutate(false)}>{isHy ? 'Հետ վերցնել' : 'Take back'}</button>
        </p>
      ) : (
        report.found === 'YELLOW' && (
          <button
            type="button"
            className="btn btn--ghost btn--sm w-fit"
            data-testid="print-approve"
            disabled={approve.isPending}
            onClick={async () => {
              const sure = await confirmDialog({
                title: isHy ? 'Ստուգե՞լ ես ամեն ինչ' : 'Have you checked everything?',
                message: [...new Set(open.map((f) => '• ' + (isHy ? f.hy : f.en)))].join('\n'),
                confirmLabel: isHy ? 'Այո, կարելի է տպել' : 'Yes, it may be printed',
              })
              if (sure) approve.mutate(true)
            }}
          >
            <IconCheck size={14} />
            {isHy ? 'Ստուգված է, կարելի է տպել' : 'Checked, may be printed'}
          </button>
        )
      )}
    </article>
  )
}

function RegionButton({ itemId, region, format }: { itemId: string; region: Region; format: 'PNG' | 'PDF' | 'SVG' }) {
  const { isHy } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="btn btn--ghost btn--sm"
      disabled={busy}
      data-busy={busy}
      data-testid={'region-file-' + region.id + '-' + format}
      onClick={async () => {
        setBusy(true)
        try {
          await saveFile('/admin/print/items/' + itemId + '/regions/' + region.id + '/file?format=' + format)
        } catch (error) {
          toast.error((isHy ? 'Ներբեռնումը ձախողվեց։ ' : '') + (error as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <IconDownload size={14} />
      {format}
    </button>
  )
}

function Findings({ list }: { list: Finding[] }) {
  const { isHy } = useI18n()
  if (!list.length) return null
  return (
    <ul className="print-findings">
      {list.map((f, i) => (
        <li key={i} data-severity={f.severity}>
          {f.severity !== 'INFO' && <IconAlert size={13} />}
          <span>
            {isHy ? f.hy : f.en}
            {f.actual && <span className="meta"> {isHy ? 'Կա՝ ' : 'Is: '}{isHy ? f.actual.replace(/ cm$/, ' սմ') : f.actual}{f.expected && (isHy ? ', պետք է՝ ' + f.expected.replace(/ cm$/, ' սմ') : ', should be: ' + f.expected)}</span>}
            {f.fixHy && <span className="block meta">{isHy ? f.fixHy : f.fixEn}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The ordered garment in the round, made of the frozen design and not of what the studio holds now. */
function Three({ itemId }: { itemId: string }) {
  const front = usePrivatePicture('/admin/print/items/' + itemId + '/picture?side=FRONT')
  const back = usePrivatePicture('/admin/print/items/' + itemId + '/picture?side=BACK')
  const { data } = useQuery({ queryKey: ['print-garment', itemId], queryFn: () => api.get<{ FRONT?: string; BACK?: string }>('/admin/print/items/' + itemId + '/garment'), staleTime: Infinity })
  if (!data || !front || !back || !data.FRONT || !data.BACK) return null
  return (
    <div className="print-three">
      <Suspense fallback={null}>
        <Garment3D pictures={{ FRONT: { garmentUrl: data.FRONT, src: front }, BACK: { garmentUrl: data.BACK, src: back } }} />
      </Suspense>
    </div>
  )
}
