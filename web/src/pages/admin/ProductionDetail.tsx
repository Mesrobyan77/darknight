import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api, getAccessToken } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatBytes, formatDateTime } from '../../lib/format'
import { toast } from '../../store/toast'
import type { ExportJobView } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { useAdminPage } from './AdminLayout'
import { IconAlert, IconArrowLeft, IconCheck, IconDownload, IconRotate } from '../../components/ui/Icons'

type Stage = 'NEW' | 'CONFIRMED' | 'PRINTING' | 'QUALITY_CHECK' | 'READY' | 'SHIPPED'

interface Detail {
  job: {
    id: string
    orderNumber: string
    orderId: string
    stage: Stage
    quantity: number
    garment: { productName: string; color: string; colorHex: string; size: string; sku: string }
    sides: Array<{ side: 'FRONT' | 'BACK'; widthMm: number; heightMm: number; dpi: number; filesReady: boolean }>
    notes: Array<{ at: string; authorLabel: string; text: string }>
  }
  design: {
    name: string
    dpi: number
    preview?: { front?: string; back?: string }
    printConfiguration: { front: boolean; back: boolean }
    fonts: Array<{ family: string; embeddable: boolean }>
    front: { width: number; height: number; objectCount: number }
    back: { width: number; height: number; objectCount: number }
  } | null
  exports: ExportJobView[]
}

const STAGES: Stage[] = ['NEW', 'CONFIRMED', 'PRINTING', 'QUALITY_CHECK', 'READY', 'SHIPPED']

export default function ProductionDetail() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { locale, isHy } = useI18n()
  const [note, setNote] = useState('')

  const query = useQuery({
    queryKey: ['admin', 'production', id],
    queryFn: () => api.get<Detail>('/admin/production/' + id),
    refetchInterval: (q) =>
      (q.state.data?.exports ?? []).some((job) => job.status === 'QUEUED' || job.status === 'PROCESSING') ? 3000 : false,
  })

  useAdminPage(
    {
      title: query.data?.job.orderNumber ?? 'JOB',
      crumbs: ['DASHBOARD', 'PRODUCTION', query.data?.job.orderNumber ?? ''],
    },
    [query.data?.job.orderNumber],
  )

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin'] })

  const setStage = useMutation({
    mutationFn: (stage: Stage) => api.patch('/admin/production/' + id + '/stage', { stage }),
    onSuccess: () => {
      void invalidate()
      toast.success(isHy ? 'Փուլը թարմացվեց' : 'Stage updated')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the stage.'),
  })

  const addNote = useMutation({
    mutationFn: (text: string) => api.post('/admin/production/' + id + '/notes', { text }),
    onSuccess: () => {
      setNote('')
      void invalidate()
    },
  })

  const retry = useMutation({
    mutationFn: (jobId: string) => api.post('/admin/production/exports/' + jobId + '/retry'),
    onSuccess: () => void invalidate(),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Retry failed.'),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const { job, design, exports } = query.data!

  const download = async (exportJob: ExportJobView) => {
    try {
      const response = await fetch('/api/admin/production/exports/' + exportJob.id + '/download', {
        credentials: 'include',
        headers: getAccessToken() ? { Authorization: 'Bearer ' + getAccessToken() } : {},
      })
      if (!response.ok) throw new Error('failed')

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download =
        job.orderNumber +
        '-' +
        exportJob.side.toLowerCase() +
        '.' +
        (exportJob.actualFormat ?? exportJob.requestedFormat).toLowerCase()
      anchor.click()
      requestAnimationFrame(() => URL.revokeObjectURL(url))
    } catch {
      toast.error(isHy ? 'Ներբեռնումը ձախողվեց' : 'The download failed.')
    }
  }

  return (
    <>
      <Link to="/admin/production" className="link meta inline-flex w-fit items-center gap-2">
        <IconArrowLeft size={14} />
        {isHy ? 'ԱՐՏԱԴՐՈՒԹՅՈՒՆ' : 'PRODUCTION'}
      </Link>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'ՓՈՒԼ' : 'Stage'}</h2>
          <Link to={'/admin/orders/' + job.orderId} className="link meta">
            {job.orderNumber}
          </Link>
        </div>
        <div className="chart-card__body flex flex-wrap gap-2">
          {STAGES.map((stage) => (
            <button
              key={stage}
              type="button"
              className="chip"
              aria-pressed={job.stage === stage}
              onClick={() => setStage.mutate(stage)}
              disabled={setStage.isPending}
            >
              {stage.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </section>

      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՀԱԳՈՒՍՏ' : 'Garment'}</h2>
            <span className="meta numeric">× {job.quantity}</span>
          </div>
          <div className="chart-card__body grid gap-3">
            <p className="flex items-center gap-2 text-step--1">
              <span className="swatch pointer-events-none" style={{ background: job.garment.colorHex }} aria-hidden="true" />
              <strong>{job.garment.productName}</strong>
            </p>
            <dl className="row-card__meta">
              <div>
                <dt>{isHy ? 'ԳՈՒՅՆ' : 'COLOR'}</dt>
                <dd>{job.garment.color}</dd>
              </div>
              <div>
                <dt>{isHy ? 'ՉԱՓՍ' : 'SIZE'}</dt>
                <dd>{job.garment.size}</dd>
              </div>
              <div>
                <dt>SKU</dt>
                <dd>{job.garment.sku}</dd>
              </div>
            </dl>

            {job.sides.map((side) => (
              <p key={side.side} className="notice notice--info">
                <strong>{side.side}</strong>
                <span className="slash">//</span>
                {Math.round(side.widthMm)} × {Math.round(side.heightMm)} mm @ {side.dpi} DPI
                <span className="slash">//</span>
                {side.filesReady ? (
                  <span className="text-ok">{isHy ? 'ՖԱՅԼԵՐԸ ՊԱՏՐԱՍՏ ԵՆ' : 'FILES READY'}</span>
                ) : (
                  <span className="text-warn">{isHy ? 'ՍՊԱՍՈՒՄ Է' : 'PENDING'}</span>
                )}
              </p>
            ))}
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ԴԻԶԱՅՆ' : 'Design'}</h2>
          </div>
          <div className="chart-card__body grid gap-3">
            {design ? (
              <>
                <div className="flex gap-3">
                  {(['front', 'back'] as const).map((side) =>
                    design.printConfiguration[side] ? (
                      <span key={side} className="kpi__thumb h-32 w-auto">
                        {design.preview?.[side] ? (
                          <img src={design.preview[side]} alt={side} loading="lazy" />
                        ) : (
                          <span className="design-card__empty">{side.toUpperCase()}</span>
                        )}
                      </span>
                    ) : null,
                  )}
                </div>
                <dl className="row-card__meta">
                  <div>
                    <dt>{isHy ? 'ԱՆՎԱՆՈՒՄ' : 'NAME'}</dt>
                    <dd>{design.name}</dd>
                  </div>
                  <div>
                    <dt>DPI</dt>
                    <dd>{design.dpi}</dd>
                  </div>
                  <div>
                    <dt>{isHy ? 'ԴԻՄԱՑ' : 'FRONT'}</dt>
                    <dd>
                      {design.front.width}×{design.front.height} px
                    </dd>
                  </div>
                  <div>
                    <dt>{isHy ? 'ՀԵՏԵՎ' : 'BACK'}</dt>
                    <dd>
                      {design.back.width}×{design.back.height} px
                    </dd>
                  </div>
                </dl>
                {design.fonts.length > 0 && (
                  <p className="meta">
                    {isHy ? 'ՏԱՌԱՏԵՍԱԿ' : 'FONTS'}
                    <span className="slash">//</span>
                    {design.fonts.map((font) => font.family + (font.embeddable ? '' : ' (no embed)')).join(', ')}
                  </p>
                )}
              </>
            ) : (
              <p className="meta">{isHy ? 'ԱՌԱՆՑ ԴԻԶԱՅՆԻ' : 'NO DESIGN'}</p>
            )}
          </div>
        </div>
      </section>

      {/* --------------------------- Production files ------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'ՏՊԱԳՐԱԿԱՆ ՖԱՅԼԵՐ' : 'Production files'}</h2>
          <span className="meta">
            {exports.filter((exportJob) => exportJob.status === 'COMPLETED').length} / {exports.length}
          </span>
        </div>
        <div className="chart-card__body exports">
          {exports.map((exportJob) => (
            <div key={exportJob.id} className="export-row">
              <span className="export-row__format">{exportJob.requestedFormat}</span>
              <span className="export-row__format text-ink-muted">{exportJob.side}</span>

              <span className="export-row__meta">
                {exportJob.status === 'COMPLETED'
                  ? [
                      exportJob.widthPx + '×' + exportJob.heightPx + ' px',
                      exportJob.dpi + ' DPI',
                      exportJob.widthMm ? exportJob.widthMm + '×' + exportJob.heightMm + ' mm' : null,
                      exportJob.fileSize ? formatBytes(exportJob.fileSize) : null,
                    ]
                      .filter(Boolean)
                      .join('  //  ')
                  : exportJob.status === 'FAILED'
                    ? (exportJob.error ?? 'Failed')
                    : (isHy ? 'ԳԵՆԵՐԱՑՎՈՒՄ Է...' : 'GENERATING...')}
              </span>

              <span
                className={
                  'badge ' +
                  (exportJob.status === 'COMPLETED'
                    ? 'badge--ok'
                    : exportJob.status === 'FAILED'
                      ? 'badge--danger'
                      : 'badge--warn')
                }
              >
                {exportJob.status}
              </span>

              {exportJob.status === 'COMPLETED' && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => void download(exportJob)}>
                  <IconDownload size={14} />
                  {isHy ? 'ՆԵՐԲԵՌՆԵԼ' : 'DOWNLOAD'}
                </button>
              )}

              {exportJob.status === 'FAILED' && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => retry.mutate(exportJob.id)}
                  disabled={retry.isPending}
                >
                  <IconRotate size={14} />
                  {isHy ? 'ԿՐԿԻՆ' : 'RETRY'}
                </button>
              )}

              {exportJob.formatNotice && (
                <span className="export-row__notice">
                  <IconAlert size={13} />
                  {exportJob.formatNotice}
                </span>
              )}

              {exportJob.validation && (
                <ul className="check-list mt-2 basis-full">
                  {exportJob.validation.checks.map((check) => (
                    <li key={check.id} data-passed={check.passed}>
                      {check.passed ? <IconCheck size={13} /> : <IconAlert size={13} />}
                      {check.label}
                      {check.detail && <span className="meta ml-1">{check.detail}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}

          {exports.length === 0 && (
            <p className="meta py-6 text-center">{isHy ? 'ՖԱՅԼԵՐ ՉԿԱՆ' : 'NO FILES FOR THIS JOB'}</p>
          )}
        </div>
      </section>

      {/* --------------------------------- Notes ------------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'ՆՇՈՒՄՆԵՐ' : 'Notes'}</h2>
        </div>
        <div className="chart-card__body grid gap-3">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (note.trim()) addNote.mutate(note.trim())
            }}
          >
            <input
              className="input"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={isHy ? 'Ավելացնել նշում...' : 'Add a note...'}
            />
            <button type="submit" className="btn btn--ghost" disabled={!note.trim() || addNote.isPending}>
              {isHy ? 'ԱՎԵԼԱՑՆԵԼ' : 'ADD'}
            </button>
          </form>

          <ol className="activity">
            {job.notes.map((entry, index) => (
              <li key={index} className="activity__row">
                <span className="activity__mark">·</span>
                <span className="text-step--1">{entry.text}</span>
                <span className="meta text-right">
                  {formatDateTime(entry.at, locale)}
                  <span className="block">{entry.authorLabel}</span>
                </span>
              </li>
            ))}
            {job.notes.length === 0 && <li className="meta py-3">{isHy ? 'ՆՇՈՒՄՆԵՐ ՉԿԱՆ' : 'NO NOTES YET'}</li>}
          </ol>
        </div>
      </section>
    </>
  )
}
